import axios from 'axios';

interface IpInfo {
  isResidential: boolean;
  isp: string;
  country: string;
  city: string;
  region: string;
  fraudScore: number;
}

export class IpVerifier {
  private cache = new Map<string, { info: IpInfo; cachedAt: number }>();
  private readonly CACHE_TTL = 3_600_000; // 1 hour

  constructor(private apiKey: string) {}

  async verify(ip: string): Promise<IpInfo> {
    // Check cache
    const cached = this.cache.get(ip);
    if (cached && Date.now() - cached.cachedAt < this.CACHE_TTL) {
      return cached.info;
    }

    try {
      const res = await axios.get(
        `https://www.ipqualityscore.com/api/json/ip/${this.apiKey}/${ip}`,
        { params: { strictness: 1, allow_public_access_points: true } }
      );

      const data = res.data;
      const info: IpInfo = {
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
    } catch {
      // Fail open in dev, fail closed in production
      if (process.env.NODE_ENV === 'production') {
        return { isResidential: false, isp: '', country: '', city: '', region: '', fraudScore: 100 };
      }
      return { isResidential: true, isp: 'Unknown', country: 'IN', city: 'Chennai', region: 'TN', fraudScore: 0 };
    }
  }
}
