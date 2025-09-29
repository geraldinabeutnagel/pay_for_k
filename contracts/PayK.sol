// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IERC20Minimal {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

contract PayK is SepoliaConfig {
    struct Content {
        address creator;
        string title;
        string description;
        string encryptedCid; // Encrypted content stored off-chain (e.g., IPFS/Arweave)
        string encryptionKeyHash; // Hash of the encryption key (placeholder for simulation)
        address paymentToken; // address(0) for native ETH
        uint256 price; // price in wei or token's smallest unit
        uint256 createdAt;
        bool exists;
    }

    uint256 public nextContentId;
    mapping(uint256 => Content) private contents;
    mapping(uint256 => mapping(address => bool)) private unlocked; // contentId => user => unlocked
    mapping(uint256 => uint256) public purchaseCount; // legacy clear counter for compatibility/analytics
    // Encrypted purchase count per contentId (FHE handle)
    mapping(uint256 => euint32) private _purchaseCountEnc;

    event ContentPublished(
        uint256 indexed contentId,
        address indexed creator,
        string title,
        address paymentToken,
        uint256 price
    );

    event PriceUpdated(uint256 indexed contentId, uint256 oldPrice, uint256 newPrice);

    event Purchased(
        uint256 indexed contentId,
        address indexed buyer,
        address indexed creator,
        address paymentToken,
        uint256 price
    );

    error NotCreator();
    error ContentNotFound();
    error AlreadyUnlocked();
    error InvalidPayment();

    function publishContent(
        string calldata title,
        string calldata description,
        string calldata encryptedCid,
        string calldata encryptionKeyHash,
        address paymentToken,
        uint256 price
    ) external returns (uint256 contentId) {
        if (price == 0) revert InvalidPayment();
        contentId = ++nextContentId;
        contents[contentId] = Content({
            creator: msg.sender,
            title: title,
            description: description,
            encryptedCid: encryptedCid,
            encryptionKeyHash: encryptionKeyHash,
            paymentToken: paymentToken,
            price: price,
            createdAt: block.timestamp,
            exists: true
        });

        emit ContentPublished(contentId, msg.sender, title, paymentToken, price);
    }

    function updatePrice(uint256 contentId, uint256 newPrice) external {
        Content storage c = contents[contentId];
        if (!c.exists) revert ContentNotFound();
        if (msg.sender != c.creator) revert NotCreator();
        if (newPrice == 0) revert InvalidPayment();
        uint256 old = c.price;
        c.price = newPrice;
        emit PriceUpdated(contentId, old, newPrice);
    }

    /// @notice Purchase content and update encrypted purchase counter using external encrypted input
    /// @param contentId The content id to purchase
    /// @param inputEuint32 The external encrypted value to add (e.g., 1)
    /// @param inputProof The input proof generated off-chain
    function purchase(uint256 contentId, externalEuint32 inputEuint32, bytes calldata inputProof) external payable {
        Content storage c = contents[contentId];
        if (!c.exists) revert ContentNotFound();
        if (unlocked[contentId][msg.sender]) revert AlreadyUnlocked();

        if (c.paymentToken == address(0)) {
            if (msg.value != c.price) revert InvalidPayment();
            (bool ok, ) = payable(c.creator).call{value: msg.value}("");
            require(ok, "ETH transfer failed");
        } else {
            bool ok = IERC20Minimal(c.paymentToken).transferFrom(msg.sender, c.creator, c.price);
            require(ok, "ERC20 transferFrom failed");
        }

        unlocked[contentId][msg.sender] = true;
        unchecked { purchaseCount[contentId] += 1; }

        // FHE: Update encrypted purchase count using provided external encrypted input
        // Convert external handle to internal encrypted value
        euint32 inc = FHE.fromExternal(inputEuint32, inputProof);
        _purchaseCountEnc[contentId] = FHE.add(_purchaseCountEnc[contentId], inc);
        // Allow contract and buyer to decrypt the updated handle
        FHE.allowThis(_purchaseCountEnc[contentId]);
        FHE.allow(_purchaseCountEnc[contentId], msg.sender);

        emit Purchased(contentId, msg.sender, c.creator, c.paymentToken, c.price);
    }

    function hasUnlocked(uint256 contentId, address account) external view returns (bool) {
        return unlocked[contentId][account];
    }

    /// @notice Return the encrypted purchase count handle for a content
    /// @dev Frontend can decrypt using Relayer SDK / mock
    function getPurchaseCountEnc(uint256 contentId) external view returns (euint32) {
        return _purchaseCountEnc[contentId];
    }

    /// @notice Creator can grant decryption permission to a specific user for the encrypted counter
    function grantPurchaseCountDecrypt(uint256 contentId, address user) external {
        Content storage c = contents[contentId];
        if (!c.exists) revert ContentNotFound();
        if (msg.sender != c.creator) revert NotCreator();
        FHE.allow(_purchaseCountEnc[contentId], user);
    }

    function getContentPublic(uint256 contentId)
        external
        view
        returns (
            address creator,
            string memory title,
            string memory description,
            string memory encryptedCid,
            string memory encryptionKeyHash,
            address paymentToken,
            uint256 price,
            uint256 createdAt
        )
    {
        Content storage c = contents[contentId];
        if (!c.exists) revert ContentNotFound();
        return (
            c.creator,
            c.title,
            c.description,
            c.encryptedCid,
            c.encryptionKeyHash,
            c.paymentToken,
            c.price,
            c.createdAt
        );
    }

    function totalContents() external view returns (uint256) {
        return nextContentId;
    }
}


