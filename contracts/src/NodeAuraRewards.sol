// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title NodeAuraRewards
 * @notice Manages node registration and epoch-based reward distribution
 * @dev Deployed on peaq EVM mainnet
 */
contract NodeAuraRewards is Ownable, ReentrancyGuard {

    IERC20 public auraToken;

    // ─── Node Registry ────────────────────────────────────────────────────────

    struct Node {
        bytes32 peaqDid;        // peaq Machine DID hash
        address wallet;
        string country;
        uint256 registeredAt;
        uint256 trustScore;     // 0–100 scaled as 0–10000 (basis points)
        bool isActive;
        bool isSlashed;
        uint256 totalBytesContributed;
        uint256 totalAuraEarned;
    }

    mapping(address => Node) public nodes;
    mapping(bytes32 => address) public didToWallet;
    address[] public nodeList;

    // ─── Epoch Management ─────────────────────────────────────────────────────

    struct Epoch {
        uint256 epochId;
        uint256 startTime;
        uint256 endTime;
        uint256 totalAuraDistributed;
        uint256 nodeCount;
        bool finalized;
    }

    uint256 public currentEpochId;
    mapping(uint256 => Epoch) public epochs;

    // ─── Pending Rewards ──────────────────────────────────────────────────────

    mapping(address => uint256) public pendingRewards;
    mapping(address => uint256) public totalClaimed;

    // ─── Referrals ────────────────────────────────────────────────────────────

    mapping(address => address) public referredBy;
    mapping(address => uint256) public referralEarnings;
    uint256 public constant REFERRAL_BPS = 1000; // 10% in basis points

    // ─── Events ───────────────────────────────────────────────────────────────

    event NodeRegistered(address indexed wallet, bytes32 peaqDid, string country);
    event NodeSlashed(address indexed wallet, string reason);
    event EpochStarted(uint256 indexed epochId, uint256 startTime);
    event EpochFinalized(uint256 indexed epochId, uint256 totalAura, uint256 nodeCount);
    event RewardsAllocated(uint256 indexed epochId, address indexed node, uint256 amount);
    event RewardClaimed(address indexed node, uint256 amount);
    event TrustScoreUpdated(address indexed node, uint256 oldScore, uint256 newScore);

    // ─── Constructor ──────────────────────────────────────────────────────────

    constructor(address _auraToken) Ownable(msg.sender) {
        auraToken = IERC20(_auraToken);
        _startNewEpoch();
    }

    // ─── Node Registration ────────────────────────────────────────────────────

    function registerNode(bytes32 peaqDid, string calldata country, address referrer) external {
        require(!nodes[msg.sender].isActive, "Already registered");
        require(didToWallet[peaqDid] == address(0), "DID already used");

        nodes[msg.sender] = Node({
            peaqDid: peaqDid,
            wallet: msg.sender,
            country: country,
            registeredAt: block.timestamp,
            trustScore: 5000, // Start at 50 (scaled)
            isActive: true,
            isSlashed: false,
            totalBytesContributed: 0,
            totalAuraEarned: 0
        });

        didToWallet[peaqDid] = msg.sender;
        nodeList.push(msg.sender);

        if (referrer != address(0) && referrer != msg.sender && nodes[referrer].isActive) {
            referredBy[msg.sender] = referrer;
        }

        emit NodeRegistered(msg.sender, peaqDid, country);
    }

    // ─── Epoch & Reward Distribution ──────────────────────────────────────────

    /**
     * @notice Called by backend after epoch ends with batch reward allocations
     * @dev Backend calculates shares off-chain based on bytes contributed
     */
    function allocateEpochRewards(
        uint256 epochId,
        address[] calldata nodeWallets,
        uint256[] calldata amounts
    ) external onlyOwner {
        require(!epochs[epochId].finalized, "Epoch already finalized");
        require(nodeWallets.length == amounts.length, "Length mismatch");
        require(nodeWallets.length > 0, "Empty allocation");

        uint256 totalDistributed = 0;

        for (uint256 i = 0; i < nodeWallets.length; i++) {
            address wallet = nodeWallets[i];
            uint256 amount = amounts[i];

            require(nodes[wallet].isActive, "Node not active");
            require(!nodes[wallet].isSlashed, "Node is slashed");

            // Apply premium multiplier for high trust nodes (trustScore >= 8000)
            uint256 finalAmount = amount;
            if (nodes[wallet].trustScore >= 8000) {
                finalAmount = (amount * 12) / 10; // 1.2x multiplier
            }

            pendingRewards[wallet] += finalAmount;
            nodes[wallet].totalAuraEarned += finalAmount;
            totalDistributed += finalAmount;

            // Handle referral bonus
            address referrer = referredBy[wallet];
            if (referrer != address(0)) {
                uint256 referralBonus = (finalAmount * REFERRAL_BPS) / 10000;
                pendingRewards[referrer] += referralBonus;
                referralEarnings[referrer] += referralBonus;
                totalDistributed += referralBonus;
            }

            emit RewardsAllocated(epochId, wallet, finalAmount);
        }

        epochs[epochId].totalAuraDistributed = totalDistributed;
        epochs[epochId].nodeCount = nodeWallets.length;
        epochs[epochId].finalized = true;

        emit EpochFinalized(epochId, totalDistributed, nodeWallets.length);

        // Start next epoch
        _startNewEpoch();
    }

    function claimReward() external nonReentrant {
        uint256 amount = pendingRewards[msg.sender];
        require(amount >= 10 ether, "Below minimum withdrawal (10 AURA)");

        pendingRewards[msg.sender] = 0;
        totalClaimed[msg.sender] += amount;

        require(auraToken.transfer(msg.sender, amount), "Transfer failed");

        emit RewardClaimed(msg.sender, amount);
    }

    // ─── Trust Score Management ───────────────────────────────────────────────

    function updateTrustScore(address wallet, uint256 newScore) external onlyOwner {
        require(newScore <= 10000, "Score out of range");
        uint256 old = nodes[wallet].trustScore;
        nodes[wallet].trustScore = newScore;
        emit TrustScoreUpdated(wallet, old, newScore);
    }

    function slashNode(address wallet, string calldata reason) external onlyOwner {
        nodes[wallet].isSlashed = true;
        nodes[wallet].isActive = false;
        pendingRewards[wallet] = 0; // Forfeit pending rewards
        emit NodeSlashed(wallet, reason);
    }

    // ─── Internal ─────────────────────────────────────────────────────────────

    function _startNewEpoch() internal {
        currentEpochId++;
        epochs[currentEpochId] = Epoch({
            epochId: currentEpochId,
            startTime: block.timestamp,
            endTime: block.timestamp + 7 days,
            totalAuraDistributed: 0,
            nodeCount: 0,
            finalized: false
        });
        emit EpochStarted(currentEpochId, block.timestamp);
    }

    // ─── Views ────────────────────────────────────────────────────────────────

    function getNode(address wallet) external view returns (Node memory) {
        return nodes[wallet];
    }

    function getPendingReward(address wallet) external view returns (uint256) {
        return pendingRewards[wallet];
    }

    function getNodeCount() external view returns (uint256) {
        return nodeList.length;
    }
}
