// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, euint8, ebool, externalEuint8, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/**
 * PenaltyChain: On-chain penalty shootout game using Zama FHEVM
 * Single-contract design: game logic + score storage + NFT mint.
 *
 * FHEVM usage mirrors Zama official template:
 * - Use external encrypted inputs (handles + inputProof)
 * - Convert with FHE.fromExternal
 * - Compute with FHE operations (eq/lt/select/add etc.)
 * - Allow decryption for msg.sender (FHE.allow)
 * - Expose encrypted handles to front-end for userDecrypt
 */
contract PenaltyGame is SepoliaConfig, ERC721 {
    using Strings for uint256;

    // Encrypted per-user best score and last score
    mapping(address => euint32) private _bestScore;
    mapping(address => euint32) private _lastScore;

    // Public encrypted leaderboards (best historical score and longest combo)
    euint32 private _globalBestScore;
    euint32 private _globalBestCombo;

    // Simple incremental tokenId
    uint256 private _nextTokenId;

    // Optional base URI (for a simple SVG data URI generation)
    string private _base;

    // Event simplified; front-end fetches handles via getters returning encrypted types
    event ScoreSubmitted(address indexed player);

    constructor() ERC721("PenaltyChain", "PEN") {
        _nextTokenId = 1;
        _base = "data:application/json;base64,"; // placeholder base; tokenURI is generated on-chain
    }

    // ===================== Core Rules =====================
    // Directions: 0 = Left, 1 = Middle, 2 = Right
    // Input:
    //  - externalEuint8[] shotDirections: player's sequence (encrypted)
    //  - bytes inputProof: proof for all inputs
    // Output state:
    //  - Updates _lastScore[player], _bestScore[player], global boards
    //  - Mints NFT with metadata reflecting score

    function submitGame(
        externalEuint8[] calldata shotDirections,
        bytes calldata inputProof
    ) external {
        require(shotDirections.length > 0, "Empty game");

        // score and combo (encrypted)
        euint32 score = FHE.asEuint32(0);
        euint32 combo = FHE.asEuint32(0);

        // Compute using FHE. For each round: if shot != keeper -> goal (+10 + combo*5). else stop streak.
        // We compute entirely under encryption using select and arithmetic.
        for (uint256 i = 0; i < shotDirections.length; i++) {
            // Convert player's external handle to encrypted value
            euint8 s = FHE.fromExternal(shotDirections[i], inputProof);
            // Generate keeper direction randomly per round in [0, 3)
            // Note: using remainder with 3 introduces a small bias; acceptable for gameplay.
            euint8 k = FHE.rem(FHE.randEuint8(), 3);

            // ebool goal = (s != k)
            ebool goal = FHE.ne(s, k);

            // If goal: combo = combo + 1 else combo = 0
            euint32 newCombo = FHE.add(combo, FHE.asEuint32(1));
            combo = FHE.select(goal, newCombo, FHE.asEuint32(0));

            // If goal: score += 10 + combo*5 (combo is already incremented above)
            euint32 base = FHE.asEuint32(10);
            euint32 bonus = FHE.mul(combo, FHE.asEuint32(5));
            euint32 addPoints = FHE.add(base, bonus);
            score = FHE.select(goal, FHE.add(score, addPoints), score);
        }

        // Update per-user last score
        _lastScore[msg.sender] = score;
        // Allow front-end decryption for user and contract self
        FHE.allow(_lastScore[msg.sender], msg.sender);
        FHE.allowThis(_lastScore[msg.sender]);

        // Update best score per-user: best = max(best, score)
        _bestScore[msg.sender] = FHE.max(_bestScore[msg.sender], score);
        FHE.allow(_bestScore[msg.sender], msg.sender);
        FHE.allowThis(_bestScore[msg.sender]);

        // Update global boards
        _globalBestScore = FHE.max(_globalBestScore, score);
        _globalBestCombo = FHE.max(_globalBestCombo, combo);
        FHE.allow(_globalBestScore, msg.sender);
        FHE.allow(_globalBestCombo, msg.sender);
        FHE.allowThis(_globalBestScore);
        FHE.allowThis(_globalBestCombo);

        // Mint NFT capturing encrypted score handle in tokenURI
        _mintScoreNFT(msg.sender, score, combo);

        // Front-end will call getters to obtain encrypted handles for decryption
        emit ScoreSubmitted(msg.sender);
    }

    // ===================== NFT =====================

    function _mintScoreNFT(address to, euint32 score, euint32 combo) internal {
        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        // No on-chain storage of plaintext. tokenURI renders simple SVG with score tier based colors.
        // We do not decrypt on-chain; front-end will decrypt handle values.
    }

    // ===================== Views (Encrypted Handles) =====================

    function getLastScore() external view returns (euint32) {
        return _lastScore[msg.sender];
    }

    function getBestScore() external view returns (euint32) {
        return _bestScore[msg.sender];
    }

    // New: explicit address getters to avoid msg.sender dependency in eth_call
    function getLastScoreOf(address account) external view returns (euint32) {
        return _lastScore[account];
    }

    function getBestScoreOf(address account) external view returns (euint32) {
        return _bestScore[account];
    }

    function getGlobalBestScore() external view returns (euint32) {
        return _globalBestScore;
    }

    function getGlobalBestCombo() external view returns (euint32) {
        return _globalBestCombo;
    }

    // Removed string handle helpers; returning encrypted types is sufficient for front-end decryption

    // ===================== NFT Metadata =====================

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        require(_ownerOf(tokenId) != address(0), "not minted");
        // Minimal metadata; front-end can enhance by off-chain decryption of scores from views above
        // Keep it simple to avoid plaintext leakage on-chain
        string memory json = string(abi.encodePacked(
            '{',
            '"name":"PenaltyChain #', tokenId.toString(), '",',
            '"description":"On-chain penalty game using FHEVM. Decrypt scores client-side.",',
            '"image":"', _svgData(), '"',
            '}'
        ));
        return string(abi.encodePacked(_base, _base64(bytes(json))));
    }

    function _svgData() internal pure returns (string memory) {
        // simple placeholder SVG data URL
        string memory svg = '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="100%" height="100%" fill="black"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="white" font-size="28">PenaltyChain</text></svg>';
        string memory encoded = _base64(bytes(svg));
        return string(abi.encodePacked("data:image/svg+xml;base64,", encoded));
    }

    // Lightweight Base64 (no external lib to keep scope tight)
    function _base64(bytes memory data) internal pure returns (string memory) {
        string memory TABLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        uint256 len = data.length;
        if (len == 0) return "";
        uint256 encodedLen = 4 * ((len + 2) / 3);
        bytes memory result = new bytes(encodedLen);
        bytes memory table = bytes(TABLE);
        uint256 j;
        for (uint256 i = 0; i < len; i += 3) {
            uint256 a = uint8(data[i]);
            uint256 b = i + 1 < len ? uint8(data[i + 1]) : 0;
            uint256 c = i + 2 < len ? uint8(data[i + 2]) : 0;
            uint256 triple = (a << 16) | (b << 8) | c;
            result[j++] = table[(triple >> 18) & 0x3F];
            result[j++] = table[(triple >> 12) & 0x3F];
            result[j++] = i + 1 < len ? table[(triple >> 6) & 0x3F] : bytes1("=");
            result[j++] = i + 2 < len ? table[triple & 0x3F] : bytes1("=");
        }
        return string(result);
    }
}
