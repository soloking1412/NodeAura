"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IpVerifier = void 0;
const axios_1 = __importDefault(require("axios"));
class IpVerifier {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.cache = new Map();
        this.CACHE_TTL = 3600000; // 1 hour
    }
    async verify(ip) {
        // Check cache
        const cached = this.cache.get(ip);
        if (cached && Date.now() - cached.cachedAt < this.CACHE_TTL) {
            return cached.info;
        }
        try {
            const res = await axios_1.default.get(`https://www.ipqualityscore.com/api/json/ip/${this.apiKey}/${ip}`, { params: { strictness: 1, allow_public_access_points: true } });
            const data = res.data;
            const info = {
                isResidential: !data.vpn && !data.tor && !data.proxy && !data.datacenter,
                isp: data.ISP || 'Unknown',
                country: data.country_code || 'XX',
                city: data.city || 'Unknown',
                region: data.region || 'Unknown',
                fraudScore: data.fraud_score || 0,
            };
            // Reject high fraud score IPs
            if (info.fraudScore > 75) {
                info.isResidential = false;
            }
            this.cache.set(ip, { info, cachedAt: Date.now() });
            return info;
        }
        catch {
            // Fail open in dev, fail closed in production
            if (process.env.NODE_ENV === 'production') {
                return { isResidential: false, isp: '', country: '', city: '', region: '', fraudScore: 100 };
            }
            return { isResidential: true, isp: 'Unknown', country: 'IN', city: 'Chennai', region: 'TN', fraudScore: 0 };
        }
    }
}
exports.IpVerifier = IpVerifier;
//# sourceMappingURL=IpVerifier.js.map