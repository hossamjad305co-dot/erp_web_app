// src/types/subscription.ts

export interface SubscriptionPlan {
  code: string;
  nameEn: string;
  nameAr: string;
  maxUsers: number;
  maxCompanies: number;
  maxBranches: number;
  maxStorageBytes: number;
  maxMonthlyTransactions: number;
  allowAdvancedFeatures: boolean;
}

export interface TenantSubscription {
  tenantId: string;
  planCode: string;
  status: 'trialing' | 'active' | 'past_due' | 'suspended' | 'canceled';
  billingCycleStart: Date;
  billingCycleEnd: Date;
  plan: SubscriptionPlan;
}

export interface TenantUsage {
  tenantId: string;
  activeUsers: number;
  activeCompanies: number;
  activeBranches: number;
  storageBytesUsed: number;
  monthlyTransactionsCount: number;
  lastResetAt: Date;
}
