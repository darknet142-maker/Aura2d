import type { SponsorAccount, SponsorCampaign, CampaignStatus, TokenTransactionResult } from '../types/token-economy.types';
import { applyTokenTransaction, getOrCreateSponsorWallet } from './token-ledger.service';

// Zéro faux sponsor pré-financé ni fausse campagne active par défaut :
// seuls les comptes sponsors et campagnes réels créés par l'Admin existent.
const INITIAL_SPONSORS: SponsorAccount[] = [];
const INITIAL_CAMPAIGNS: SponsorCampaign[] = [];

const sponsorsRegistry: SponsorAccount[] = [...INITIAL_SPONSORS];
const campaignsRegistry: SponsorCampaign[] = [...INITIAL_CAMPAIGNS];

export function getSponsorAccounts(): SponsorAccount[] {
  return [...sponsorsRegistry];
}

export function registerSponsorAccount(account: SponsorAccount): SponsorAccount {
  const existing = sponsorsRegistry.find((s) => s.id === account.id);
  if (existing) return existing;
  sponsorsRegistry.push(account);
  return account;
}

export function getSponsorCampaigns(statusFilter?: CampaignStatus): SponsorCampaign[] {
  if (!statusFilter) return [...campaignsRegistry];
  return campaignsRegistry.filter((c) => c.status === statusFilter);
}

export function fundSponsorAccount(sponsorId: string, amountTokens: number, note?: string): TokenTransactionResult {
  const sp = sponsorsRegistry.find((s) => s.id === sponsorId);
  if (!sp) return { success: false, error: 'Compte partenaire introuvable' };
  const idemKey = `fund-${sponsorId}-${Date.now()}`;
  return applyTokenTransaction({
    idempotencyKey: idemKey, sourceBucket: 'SYSTEM_PLATFORM', destinationBucket: 'SPONSOR_FUNDING',
    amountTokens, sponsorId, reason: 'FUNDING', referenceNote: note || `Financement officiel par virement/Mobile Money de ${sp.name}`,
  });
}

export function createAndFundCampaign(
  payload: Omit<SponsorCampaign, 'id' | 'reservedTokens' | 'distributedTokens' | 'status'>
): { success: boolean; campaign?: SponsorCampaign; error?: string } {
  const sp = sponsorsRegistry.find((s) => s.id === payload.sponsorId);
  if (!sp) return { success: false, error: 'Compte partenaire inexistant' };
  if (!sp.isVerified) return { success: false, error: 'Le compte partenaire doit être vérifié par l’administration' };

  const requiredTokens = payload.totalBudgetTokens || (payload.maxParticipants * payload.rewardPerMission);
  if (requiredTokens <= 0) return { success: false, error: 'Budget de campagne invalide (> 0 requis)' };

  const spWallet = getOrCreateSponsorWallet(payload.sponsorId);
  if (spWallet.remainingAvailableTokens < requiredTokens) {
    return { success: false, error: `Budget sponsor disponible insuffisant (${spWallet.remainingAvailableTokens} dispo, ${requiredTokens} requis)` };
  }

  const campId = `camp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const idemKey = `camp-reserve-${campId}`;

  const reserveTx = applyTokenTransaction({
    idempotencyKey: idemKey, sourceBucket: 'SPONSOR_FUNDING', destinationBucket: 'CAMPAIGN_BUDGET',
    amountTokens: requiredTokens, sponsorId: payload.sponsorId, campaignId: campId,
    reason: 'CAMPAIGN_RESERVE', referenceNote: `Réservation budget campagne « ${payload.title} »`,
  });

  if (!reserveTx.success) return { success: false, error: reserveTx.error };

  const campaign: SponsorCampaign = {
    ...payload, id: campId, totalBudgetTokens: requiredTokens, reservedTokens: requiredTokens,
    distributedTokens: 0, status: 'ACTIVE',
  };

  campaignsRegistry.unshift(campaign);
  return { success: true, campaign };
}

export function getCampaignById(campaignId: string): SponsorCampaign | undefined {
  return campaignsRegistry.find((c) => c.id === campaignId);
}

export function incrementCampaignDistributedTokens(campaignId: string, amount: number): boolean {
  const camp = campaignsRegistry.find((c) => c.id === campaignId);
  if (!camp) return false;
  camp.distributedTokens += amount;
  if (camp.distributedTokens >= camp.totalBudgetTokens) {
    camp.status = 'COMPLETED';
  }
  return true;
}
