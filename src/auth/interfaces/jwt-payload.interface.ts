export interface JwtPayload {
  sub: string;
  email?: string;
  username: string;
  groups?: string[];
  iss?: string;
  tokenUse?: string;
}

