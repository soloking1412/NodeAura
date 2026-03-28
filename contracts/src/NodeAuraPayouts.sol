// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title NodeAuraPayouts
 * @notice Manages node registration and epoch-based USDC reward distribution.
 *         No custom token — payouts are in USDC (6 decimals).
 * @dev Deployed on peaq EVM mainnet. USDC bridged via Wormhole or LayerZero.
 */
contract NodeAuraPayouts is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public usdc;

    uint256 public constant MIN_PAYOUT_USDC = 1_000_000;   // 1 USDC (6 decimals)
    uint256 public constant REFERRAL_BPS    = 1000;         // 10%
    uint256 public constant PREMIUM_BPS     = 12000;        // 1.2x = 120%
    uint256 public constant PREMIUM_TRUST   = 8000;         // trust >= 80 (scaled)

    // ─── Node Registry ────────────────────────────────────────────────────────

    struct Node {
        bytes32 peaqDid;
        address wallet;
        string  country;
        uint256 registeredAt;
        uint256 trustScore;      // 0–10000 basis points (5000 = 50/100)
        bool    isActive;
        bool    isSlashed;
        uint256 totalBytesContributed;
        uint256 totalUsdcEarned; // 6-decimal USDC units
    }

    mapping(address  => Node)    public nodes;
    mapping(bytes32  => address) public didToWallet;
    address[]                    public nodeList;

    // ─── Epoch Management ─────────────────────────────────────────────────────

    struct Epoch {
        uint256 epochId;
        uint256 startTime;
        uint256 endTime;
        uint256 totalUsdcDistributed;
        uint256 nodeCount;
        bool    finalized;
    }

    uint256                    public currentEpochId;
    mapping(uint256 => Epoch)  public epochs;

    // ─── Pending Payouts ──────────────────────────────────────────────────────

    mapping(address => uint256) public pendingPayouts;  // 6-decimal USDC
    mapping(address => uint256) public totalClaimed;

    // ─── Treasury ─────────────────────────────────────────────────────────────

    address public treasury;      // 30% protocol fee
    address public ecosystemFund; // 10% peaq ecosystem

    uint256 public constant NODE_BPS      = 6000; // 60%
    uint256 public constant TREASURY_BPS  = 3000; // 30%
    uint256 public constant ECOSYSTEM_BPS = 1000; // 10%

    // ─── Referrals ────────────────────────────────────────────────────────────

    mapping(address => address) public referredBy;
    mapping(address => uint256) public referralEarnings;

    // ─── Events ───────────────────────────────────────────────────────────────

    event NodeRegistered(address indexed wallet, bytes32 peaqDid, string country);
    event NodeSlashed(address indexed wallet, string reason);
    event EpochStarted(uint256 indexed epochId, uint256 startTime);
    event EpochFinalized(uint256 indexed epochId, uint256 totalUsdc, uint256 nodeCount);
    event PayoutAllocated(uint256 indexed epochId, address indexed node, uint256 usdc);
    event PayoutClaimed(address indexed node, uint256 usdc);
    event TrustUpdated(address indexed node, uint256 oldScore, uint256 newScore);
    event RevenueDeposited(uint256 usdc, uint256 toNodes, uint256 toTreasury, uint256 toEcosystem);

    // ─── Constructor ──────────────────────────────────────────────────────────

    constructor(
        address _usdc,
        address _treasury,
        address _ecosystemFund
    ) Ownable(msg.sender) {
        usdc         = IERC20(_usdc);
        treasury     = _treasury;
        ecosystemFund= _ecosystemFund;
        _startNewEpoch();
    }

    // ─── Revenue Deposit (called by backend after collecting B2B payments) ────

    /**
     * @notice Owner deposits collected B2B revenue. Contract splits it
     *         60/30/10 and holds the node share for epoch distribution.
     */
    function depositRevenue(uint256 amount) external onlyOwner {
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        uint256 toTreasury  = (amount * TREASURY_BPS)  / 10000;
        uint256 toEcosystem = (amount * ECOSYSTEM_BPS) / 10000;
        uint256 toNodes     = amount - toTreasury - toEcosystem;

        usdc.safeTransfer(treasury,      toTreasury);
        usdc.safeTransfer(ecosystemFund, toEcosystem);
        // toNodes stays in contract for epoch allocation

        emit RevenueDeposited(amount, toNodes, toTreasury, toEcosystem);
    }

    // ─── Node Registration ────────────────────────────────────────────────────

    function registerNode(
        bytes32 peaqDid,
        string calldata country,
        address referrer
    ) external {
        require(!nodes[msg.sender].isActive,       "Already registered");
        require(didToWallet[peaqDid] == address(0),"DID already used");

        nodes[msg.sender] = Node({
            peaqDid:               peaqDid,
            wallet:                msg.sender,
            country:               country,
            registeredAt:          block.timestamp,
            trustScore:            5000,
            isActive:              true,
            isSlashed:             false,
            totalBytesContributed: 0,
            totalUsdcEarned:       0
        });

        didToWallet[peaqDid] = msg.sender;
        nodeList.push(msg.sender);

        if (
            referrer != address(0) &&
            referrer != msg.sender &&
            nodes[referrer].isActive
        ) {
            referredBy[msg.sender] = referrer;
        }

        emit NodeRegistered(msg.sender, peaqDid, country);
    }

    // ─── Epoch Distribution ───────────────────────────────────────────────────

    /**
     * @notice Called by backend weekly with batch USDC allocations.
     *         Amounts are already the node-share portion (post 60/30/10 split).
     */
    function allocateEpochPayouts(
        uint256   epochId,
        address[] calldata nodeWallets,
        uint256[] calldata amounts      // 6-decimal USDC
    ) external onlyOwner {
        require(!epochs[epochId].finalized,          "Already finalized");
        require(nodeWallets.length == amounts.length, "Length mismatch");
        require(nodeWallets.length > 0,               "Empty allocation");

        uint256 totalDistributed;

        for (uint256 i; i < nodeWallets.length; ++i) {
            address wallet = nodeWallets[i];
            uint256 amount = amounts[i];

            if (!nodes[wallet].isActive || nodes[wallet].isSlashed) continue;

            // Premium 1.2x for high-trust nodes
            uint256 final = nodes[wallet].trustScore >= PREMIUM_TRUST
                ? (amount * PREMIUM_BPS) / 10000
                : amount;

            pendingPayouts[wallet]        += final;
            nodes[wallet].totalUsdcEarned += final;
            totalDistributed              += final;

            // Referral bonus
            address ref = referredBy[wallet];
            if (ref != address(0)) {
                uint256 bonus = (final * REFERRAL_BPS) / 10000;
                pendingPayouts[ref]        += bonus;
                referralEarnings[ref]      += bonus;
                totalDistributed           += bonus;
            }

            emit PayoutAllocated(epochId, wallet, final);
        }

        epochs[epochId].totalUsdcDistributed = totalDistributed;
        epochs[epochId].nodeCount            = nodeWallets.length;
        epochs[epochId].finalized            = true;

        emit EpochFinalized(epochId, totalDistributed, nodeWallets.length);
        _startNewEpoch();
    }

    // ─── Claim ────────────────────────────────────────────────────────────────

    function claimPayout() external nonReentrant {
        uint256 amount = pendingPayouts[msg.sender];
        require(amount >= MIN_PAYOUT_USDC, "Below 1 USDC minimum");
        require(usdc.balanceOf(address(this)) >= amount, "Insufficient contract balance");

        pendingPayouts[msg.sender] = 0;
        totalClaimed[msg.sender]  += amount;

        usdc.safeTransfer(msg.sender, amount);
        emit PayoutClaimed(msg.sender, amount);
    }

    // ─── Admin ────────────────────────────────────────────────────────────────

    function updateTrustScore(address wallet, uint256 newScore) external onlyOwner {
        require(newScore <= 10000, "Out of range");
        uint256 old = nodes[wallet].trustScore;
        nodes[wallet].trustScore = newScore;
        emit TrustUpdated(wallet, old, newScore);
    }

    function slashNode(address wallet, string calldata reason) external onlyOwner {
        nodes[wallet].isActive    = false;
        nodes[wallet].isSlashed   = true;
        pendingPayouts[wallet]    = 0;     // forfeit
        emit NodeSlashed(wallet, reason);
    }

    function updateTreasury(address _treasury) external onlyOwner {
        treasury = _treasury;
    }

    function updateEcosystemFund(address _fund) external onlyOwner {
        ecosystemFund = _fund;
    }

    // Emergency: rescue stuck USDC (owner only, after epoch)
    function rescueUsdc(uint256 amount) external onlyOwner {
        usdc.safeTransfer(treasury, amount);
    }

    // ─── Views ────────────────────────────────────────────────────────────────

    function getNode(address wallet) external view returns (Node memory) {
        return nodes[wallet];
    }

    function getPendingPayout(address wallet) external view returns (uint256) {
        return pendingPayouts[wallet];
    }

    function getNodeCount() external view returns (uint256) {
        return nodeList.length;
    }

    function getContractBalance() external view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    // ─── Internal ─────────────────────────────────────────────────────────────

    function _startNewEpoch() internal {
        ++currentEpochId;
        epochs[currentEpochId] = Epoch({
            epochId:              currentEpochId,
            startTime:            block.timestamp,
            endTime:              block.timestamp + 7 days,
            totalUsdcDistributed: 0,
            nodeCount:            0,
            finalized:            false
        });
        emit EpochStarted(currentEpochId, block.timestamp);
    }
}
