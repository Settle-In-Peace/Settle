export interface User {
    id: string;
    email: string;
    name: string;
    role: string;
    phone?: string;
    phoneVerified?: boolean;
    phoneVerifiedAt?: string;
    address?: string;
    createdAt: string;
    updatedAt: string;
}
export interface AuthResponse {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: User;
}
export interface LoginCredentials {
    email: string;
    password: string;
}
export interface RegisterData {
    email: string;
    password: string;
    name: string;
    phone: string;
    tosAccepted?: boolean;
    tosConsentVersion?: string;
}
export interface ApiError {
    message: string;
    statusCode: number;
    error?: string;
}
//# sourceMappingURL=index.d.ts.map