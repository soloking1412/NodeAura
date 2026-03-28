interface IpInfo {
    isResidential: boolean;
    isp: string;
    country: string;
    city: string;
    region: string;
    fraudScore: number;
}
export declare class IpVerifier {
    private apiKey;
    private cache;
    private readonly CACHE_TTL;
    constructor(apiKey: string);
    verify(ip: string): Promise<IpInfo>;
}
export {};
//# sourceMappingURL=IpVerifier.d.ts.map