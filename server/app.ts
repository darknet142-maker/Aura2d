import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  emitStructuredLog,
  reportErrorToSentryIfConfigured,
  requestObservabilityMiddleware,
} from './observability/structuredLogger.js';
import { getDistributedInfraStatus } from './services/distributedState.service.js';
import { enqueueCriticalServerlessWrite } from './services/serverlessWriteDrain.service.js';
import { getServerEnv } from './config/env.js';
import {
  createApiRateLimiters,
  createCorsMiddleware,
  createHelmetMiddleware,
  permissionsPolicyMiddleware,
  prototypePollutionGuard,
  validateBody,
} from './middleware/security.js';
import {
  SUPER_ADMIN_GOD_EMAIL,
  computeUsernameCooldown,
  isIpBanned,
  isSuperAdminGodUser,
  optionalAuth,
  requireAdmin,
  requireAuth,
} from './middleware/auth.js';
import {
  configureGuardiansAndRotateKey,
  confirmTotpForGod,
  createAdminPromotionChallenge,
  enrollTotpForGod,
  getMyGuardianShard,
  getSuperAdminVaultOverview,
  triggerGodTrapAndAutoBan,
  verifyAndPromoteNewAdmin,
} from './services/superAdminGod.service.js';
import {
  detectVerifiedMediaSignature,
  parseHttpByteRange,
  resolveSafeMediaPath,
  type AllowedMediaKind,
} from './security/fileValidation.js';
import {
  getRecentSecurityAuditLogs,
  getSecurityAuditStats,
  recordSecurityAudit,
} from './security/auditLog.js';
import {
  adminReactivateUser,
  adminSuspendUser,
  authenticateUserAccount,
  checkUsernameAvailability,
  deactivateOwnAccount,
  deleteOwnAccountPermanently,
  getLocalOnboardingProfile,
  listAllPlatformUsersForAdmin,
  logoutUserGlobally,
  reactivateOwnAccount,
  registerUserAccount,
  saveUserOnboardingProfile,
  superAdminDeleteUserPermanently,
  updateUserProfileSecure,
} from './services/authStore.service.js';
import {
  adminFundSponsorAtomic,
  adminGrantBetaSubscriptionAtomic,
  claimServerDailyReward,
  completeServerSponsoredMission,
  ensureUserEconomyHydrated,
  getAdminLedgerEntries,
  getOrCreateServerUserWallet,
  getServerDailyRewardStatus,
  getUserActiveSubscription,
  getUserEffectivePlanId,
  getUserLedgerEntries,
  getUserSubscriptionsList,
  listActiveCampaigns,
  redeemPassWithTokensAtomic,
} from './services/acidTokenEconomy.service.js';
import {
  getUserPaymentTransactions,
  initiateServerMobileMoneyPayment,
  processVerifiedPaymentWebhook,
} from './services/paymentGateway.service.js';
import {
  ensurePlaybackSessionHydrated,
  flushPlaybackSessionPersistence,
  getServerStreamMetricsSnapshot,
  issuePlaybackSession,
  recordSessionHeartbeat,
  validatePlaybackSession,
} from './services/proofOfListen.service.js';
import { computeExactIntegerRoyaltyPeriod } from './services/royaltyLedgerServer.service.js';
import {
  confirmSecureDownloadTicket,
  createSecureDownloadTicket,
  flushDownloadTicketPersistence,
} from './services/qrDownloadServer.service.js';
import {
  createSharedSocialPost,
  createSharedStatus,
  deleteSharedSeries,
  deleteSharedSocialPost,
  deleteSharedStatus,
  editSharedSocialPost,
  getSocialPostByIdForAdmin,
  getUserSeriesPreferences,
  listActiveSharedStatuses,
  listAllSocialPostsForAdmin,
  listSharedSocialPosts,
  listSharedSocialPostsPaginated,
  listSocialPostReportsForAdmin,
  listUserSubmittedPostReports,
  markUserSeriesEpisodeWatchedInDb,
  reactToSharedSocialPost,
  reactToSharedStatus,
  removeSocialCommentByAdmin,
  reportSharedSocialPost,
  resolveSocialPostReportByAdmin,
  sanitizeVoiceNoteAudioUrl,
  togglePostModerationVisibilityByAdmin,
  toggleUserSeriesFollowInDb,
  updateSharedSeriesMetadata,
  updateSocialCommentCensorByAdmin,
  type SocialPostReportStatus,
} from './services/socialFeedServer.service.js';
import {
  createSocialCommentReport,
  evaluateContentAutoModeration,
  getModerationRules,
  hydrateSocialCommentReportsFromDb,
  incrementAuthorStrike,
  listModerationDecisions,
  listSocialCommentReportsForAdmin,
  recordModerationDecision,
  resolveSocialCommentReportRecord,
  updateModerationRules,
} from './services/adminModerationEngine.service.js';
import { isFfmpegAvailable } from './services/audioTranscoder.service.js';
import {
  acknowledgeWelcomeBriefing,
  awardUserInfluencePoints,
  getWelcomeBriefingSnapshot,
  listRealUserDevices,
  recordUserDeviceHeartbeat,
  revokeUserDeviceById,
} from './services/deviceTelemetryServer.service.js';
import {
  cancelPendingHandoverByRequester,
  claimSingleDeviceSession,
  decideSessionHandoverByOwner,
  getHandoverStatusForRequester,
  releaseSingleDeviceSession,
  verifySingleDeviceSession,
} from './services/singleDeviceSession.service.js';
import {
  processAndPersistOfflineSyncBatch,
} from './services/offlineStreamPersistence.service.js';
import {
  ALL_PARTNER_ENTITY_TYPES,
  activatePartnerProSubscription,
  authenticatePartnerPortal,
  buildPartnerDashboardPayload,
  createPartnerPayoutRequest,
  createPartnerPortalByAdmin,
  findPartnerPortalById,
  findPartnerPortalBySlug,
  isCreativeServiceProType,
  isPartnerProActive,
  listAllPartnerPortalsForAdmin,
  listPartnerMessages,
  listPartnerPasswordResetRequests,
  listPartnerSubmissions,
  resolvePartnerPasswordResetRequest,
  reviewPartnerSubmissionByAdmin,
  sendPartnerSupportMessage,
  submitPartnerPasswordResetRequest,
  submitPartnerTrack,
  toPublicPartnerPortal,
  updatePartnerOwnSettings,
  updatePartnerPortalByAdmin,
  updatePartnerPortalLogo,
  verifyPartnerSessionToken,
  type PartnerEntityType,
  type PartnerTokenClaims,
} from './services/partnerPortal.service.js';
import {
  getUserBlueBadgeState,
  listPendingBlueBadgeRequests,
  requestOrActivateUserBlueBadge,
  setUserBlueBadgeByAdmin,
} from './services/blueBadgeRegistry.service.js';
import {
  clearRealtimeListeningPulse,
  recordAnonymizedStreamEvent,
  recordRealtimeListeningPulse,
} from './services/realtimeListeningAnalytics.service.js';
import {
  buildCatalogOpportunityRadar,
  createProAdCampaign,
  createProCollaborationProposal,
  getPortalCollaborationUnreadSummary,
  getTrackProductionStatusMap,
  listPortalCollaborations,
  listProAdCampaigns,
  listProDirectoryAndSpotlight,
  listPublicListenerProAdCampaigns,
  markProCollaborationMessagesRead,
  openOrCreateDirectCollaboration,
  recordProAdCampaignMetric,
  sendProCollaborationMessage,
  updateProAdCampaignStatus,
  updateProCollaborationStatus,
  updateTrackProductionStatus,
} from './services/proCollaborationNetwork.service.js';
import {
  archiveOrDeclineMatchWish,
  createCollaborationMatchWish,
  getCollaborationMatchOverview,
  getPortalMatchUnreadCount,
  markMatchNotificationsRead,
  markMatchWishlistViewed,
  startCollaborationChatFromMatch,
} from './services/proCollaborationMatch.service.js';
import {
  createProDemo,
  deleteProDemo,
  FREE_PORTAL_MAX_DEMOS,
  getConsultableProProfile,
  getPublicProLegalDocumentBySlug,
  listProAbuseReportsForAdmin,
  listProDemosForPortal,
  listPublicReviewsForPortal,
  PRO_PORTAL_MAX_DEMOS,
  recordProDemoPlay,
  replyToProPublicReview,
  resolveProAbuseReportByAdmin,
  submitProAbuseReport,
  summarizeProReviews,
  upsertProPublicReview,
  verifyDemoBinarySignature,
} from './services/proPortfolioAndSafety.service.js';
import {
  addLabelRosterArtist,
  createPortalRecoverySnapshot,
  deleteProPdfDocument,
  listLabelRosterArtists,
  listPortalSecurityStrikes,
  listProPdfDocumentsForOwner,
  listProPdfDocumentsForProfile,
  migratePortalDataToTargetPortal,
  readAuthorizedProPdfDocument,
  removeLabelRosterArtist,
  uploadAndVerifyProPdfDocument,
  type ProPdfDocumentKind,
} from './services/proDocumentsAndRoster.service.js';
import {
  appendPortalDossierEvent,
  readPortalDossierOnDemand,
} from './services/portalAuditDossier.service.js';
import {
  publishPartnerLiveEvent,
  subscribePartnerLiveEvents,
} from './services/partnerRealtimeBus.service.js';
import {
  authenticateBugadaPortal,
  buildBugadaDashboardPayload,
  certifyBugadaStatement,
  createBugadaAccountByAdmin,
  createBugadaStatement,
  findBugadaAccountById,
  listBugadaAccountsForAdmin,
  listBugadaLiaisonMessages,
  postBugadaLiaisonMessage,
  rotateBugadaPasswordByAdmin,
  upsertBugadaMember,
  verifyBugadaSessionToken,
  type BugadaTokenClaims,
} from './services/bugadaPortal.service.js';
import {
  getAdminSessionAudit24x7Overview,
  recordSessionConnect,
  recordSessionDisconnect,
  recordSessionHeartbeat as recordAuditSessionHeartbeat,
} from './services/sessionAudit24x7.service.js';
import {
  getAdminUserFullActivityHistory,
  recordUserActivityEvents,
  type ActivityEventCategory,
} from './services/userActivityHistory.service.js';
import {
  awardDropPointsForAction,
  getUserDropPointsSnapshot,
  redeemDropPointsForBenefit,
  type DropPointsActionCode,
  type DropPointsBenefitId,
} from './services/dropPointsEngine.service.js';
import {
  deleteTrackFromSupabase,
  fetchSupabaseTracks,
  getServerSupabase,
  getServerSupabaseAdmin,
  upsertTrackToSupabase,
} from '../src/services/cloud/serverSupabaseBridge.js';
import { REAL_CATALOGUE_SEED } from '../src/services/cloud/realCatalogueSeed.js';
import { UNIFIED_PLANS } from '../src/shared/constants/plans.config.js';
import {
  DEFAULT_AVATAR_PRESET_ID,
  isValidAvatarPresetId,
} from '../src/shared/constants/avatarPresets.js';
import {
  isSafeEntityId,
  validateSafeExternalUrl,
} from '../src/shared/utils/securitySanitizers.js';
import type { AlbumNode, Track } from '../src/shared/types/domain.types.js';

// ============================================================================
// SCHÉMAS ZOD STRICTS (.strict() BLOQUE TOUT MASS ASSIGNMENT)
// ============================================================================

const deviceHeartbeatSchema = z
  .object({
    deviceFingerprint: z.string().trim().min(6).max(120),
    deviceLabel: z.string().trim().min(2).max(140),
    deviceType: z.enum(['MOBILE', 'TABLET', 'DESKTOP']),
    deviceBrand: z.string().trim().max(60).nullable().optional(),
    deviceModel: z.string().trim().max(100).nullable().optional(),
    osName: z.string().trim().min(1).max(60),
    osVersion: z.string().trim().max(40).nullable().optional(),
    browserName: z.string().trim().min(1).max(60),
    browserVersion: z.string().trim().max(40).nullable().optional(),
    gpuRenderer: z.string().trim().max(120).nullable().optional(),
    cpuCores: z.number().int().min(1).max(256).nullable().optional(),
    memoryGb: z.number().min(0.25).max(512).nullable().optional(),
    screenResolution: z.string().trim().max(48).nullable().optional(),
    architecture: z.string().trim().max(40).nullable().optional(),
    isPwa: z.boolean().optional(),
    timezone: z.string().trim().max(80).nullable().optional(),
    language: z.string().trim().max(32).nullable().optional(),
    connectionType: z.string().trim().max(32).nullable().optional(),
  })
  .strict();

const welcomeAckSchema = z
  .object({
    appliedPoints: z.number().int().min(0).max(1_000_000).optional(),
    currentRank: z.number().int().min(1).max(10_000_000).optional(),
  })
  .strict();

const influenceEventSchema = z
  .object({
    action: z.enum(['FULL_LISTEN', 'RECOMMEND', 'COMMENT', 'REACTION_VIDEO']),
  })
  .strict();

const handoverDecideSchema = z
  .object({
    requestId: z.string().trim().min(6).max(120),
    deviceFingerprint: z.string().trim().min(6).max(128),
    sessionId: z.string().trim().min(6).max(128),
    decision: z.enum(['APPROVE', 'DENY']),
  })
  .strict();

const sessionConnectSchema = z
  .object({
    sessionId: z.string().trim().min(8).max(128).optional(),
    deviceId: z.string().trim().min(4).max(128),
    deviceLabel: z.string().trim().min(2).max(140),
    deviceType: z.enum(['MOBILE', 'TABLET', 'DESKTOP']).default('DESKTOP'),
    osName: z.string().trim().min(1).max(60).default('Inconnu'),
    browserName: z.string().trim().min(1).max(60).default('Navigateur'),
    networkType: z.string().trim().max(40).nullable().optional(),
    appVersion: z.string().trim().max(64).nullable().optional(),
  })
  .strict();

const sessionHeartbeatSchema = z
  .object({
    sessionId: z.string().trim().min(8).max(128),
    tracksPlayedDelta: z.number().int().min(0).max(50).optional(),
    videosWatchedDelta: z.number().int().min(0).max(50).optional(),
    offlineSyncDelta: z.number().int().min(0).max(100).optional(),
    networkType: z.string().trim().max(40).nullable().optional(),
    currentTrackId: z.string().trim().max(128).nullable().optional(),
    currentTrackTitle: z.string().trim().max(180).nullable().optional(),
    currentArtistName: z.string().trim().max(140).nullable().optional(),
    isPlaying: z.boolean().optional(),
    audioQuality: z.string().trim().max(32).nullable().optional(),
    deviceType: z.enum(['MOBILE', 'TABLET', 'DESKTOP']).optional(),
    isSponsored: z.boolean().optional(),
  })
  .strict();

const sessionDisconnectSchema = z
  .object({
    sessionId: z.string().trim().min(8).max(128),
    userId: z.string().trim().min(2).max(128).optional(),
    reason: z.enum(['LOGOUT', 'TAB_CLOSED', 'HANDOVER', 'TIMEOUT', 'REVOKED']).optional(),
  })
  .strict();

const dropPointsEarnSchema = z
  .object({
    actionCode: z.enum([
      'DAILY_PRESENCE',
      'TRACK_FULL_LISTEN',
      'NEW_ARTIST_DISCOVERY',
      'LIKE_CONTENT',
      'SHARE_CONTENT',
      'COMMENT_CONSTRUCTIVE',
      'FOLLOW_ARTIST',
      'PLAYLIST_CURATION',
    ]),
    targetId: z.string().trim().max(160).nullable().optional(),
    detailLabel: z.string().trim().max(180).optional(),
    listenSeconds: z.number().int().min(0).max(36_000).optional(),
    commentLength: z.number().int().min(0).max(5_000).optional(),
  })
  .strict();

const dropPointsRedeemSchema = z
  .object({
    benefitId: z.enum([
      'EXTRA_PLAYLISTS_2',
      'PASS_24H_REWARD',
      'CONCERT_PRESALE_PASS',
      'PASS_7J_REWARD',
      'PREMIUM_30J_REWARD',
    ]),
  })
  .strict();

const handoverCancelSchema = z
  .object({
    requestId: z.string().trim().min(6).max(120),
    deviceFingerprint: z.string().trim().min(6).max(128),
  })
  .strict();

const partnerPortalLoginSchema = z
  .object({
    password: z.string().min(4).max(128),
  })
  .strict();

const partnerEntityTypeEnum = z.enum(
  ALL_PARTNER_ENTITY_TYPES as unknown as [PartnerEntityType, ...PartnerEntityType[]]
);

const adminCreatePartnerPortalSchema = z
  .object({
    entityName: z.string().trim().min(2).max(120),
    entityType: partnerEntityTypeEnum,
    slug: z.string().trim().max(64).optional(),
    password: z.string().min(6, 'Mot de passe de 6 caractères minimum requis').max(128),
    logoDataUrl: z.string().max(480_000).nullable().optional(),
    contactEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
    contactPhone: z.string().trim().max(40).optional().or(z.literal('')),
    royaltySplitPct: z.number().min(1).max(100).optional(),
    professionSpecialty: z.string().trim().max(160).optional(),
    city: z.string().trim().max(100).optional(),
    minRateFcfa: z.number().int().min(0).max(100_000_000).optional(),
    maxRateFcfa: z.number().int().min(0).max(100_000_000).optional(),
    proPlanTier: z.enum(['FREE', 'PRO_MONTHLY', 'PRO_ANNUAL']).optional(),
  })
  .strict();

const partnerLogoUpdateSchema = z
  .object({
    logoDataUrl: z.string().max(480_000).nullable(),
  })
  .strict();

const partnerForgotPasswordSchema = z
  .object({
    requesterContact: z.string().trim().min(3, 'Veuillez indiquer votre contact WhatsApp ou e-mail.').max(140),
    reasonNote: z.string().trim().max(400).optional(),
  })
  .strict();

const adminResolvePasswordResetSchema = z
  .object({
    status: z.enum(['RESOLVED', 'DISMISSED']),
    newPassword: z.string().min(8).max(128).optional(),
    adminNote: z.string().trim().max(300).optional(),
  })
  .strict();

const adminUpdatePartnerPortalSchema = z
  .object({
    newPassword: z.string().min(6).max(128).optional(),
    isActive: z.boolean().optional(),
    royaltySplitPct: z.number().min(1).max(100).optional(),
    contactEmail: z.string().trim().max(160).optional(),
    contactPhone: z.string().trim().max(40).optional(),
    proPlanTier: z.enum(['FREE', 'PRO_MONTHLY', 'PRO_ANNUAL']).optional(),
    blueBadgeVerified: z.boolean().optional(),
  })
  .strict();

const partnerProSubscriptionSchema = z
  .object({
    tier: z.enum(['PRO_MONTHLY', 'PRO_ANNUAL']),
  })
  .strict();

const userBlueBadgeRequestSchema = z
  .object({
    activateImmediately: z.boolean().optional(),
  })
  .strict();

const adminUserBlueBadgeSchema = z
  .object({
    verified: z.boolean(),
  })
  .strict();

const partnerSubmitTrackSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    artist: z.string().trim().min(1).max(120),
    featuringArtists: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
    featuringSplitMode: z.enum(['70_30', '50_50']).default('70_30'),
    album: z.string().trim().min(1).max(160).default('Single'),
    category: z.string().trim().min(1).max(80).default('Ntcham'),
    labelName: z.string().trim().min(1).max(120),
    copyrightText: z.string().trim().max(240).default(''),
    beatmakerName: z.string().trim().min(1).max(120),
    soundEngineerName: z.string().trim().min(1).max(120),
    recordingEngineerName: z.string().trim().max(120).default(''),
    mixingEngineerName: z.string().trim().max(120).default(''),
    masteringEngineerName: z.string().trim().max(120).default(''),
    lyricistName: z.string().trim().max(120).default(''),
    isExternalLyricist: z.boolean().default(false),
    isInstrumental: z.boolean().default(false),
    audioUrl: z.string().trim().min(1).max(2048),
    coverUrl: z.string().trim().max(500_000).default(''),
    audioCodec: z.enum(['FLAC', 'WAV', 'OPUS', 'AAC']).default('FLAC'),
    lufsMasterLevel: z.number().min(-30).max(0).default(-14),
    duration: z.number().int().min(10).max(7200).default(180),
    dropStart: z.number().int().min(0).max(7000).default(30),
    dropDuration: z.number().int().min(5).max(60).default(30),
    bpm: z.number().int().min(40).max(240).default(120),
    musicalKey: z.string().trim().max(24).default(''),
    lyrics: z
      .array(
        z.object({
          time: z.number().min(0).max(7200),
          text: z.string().max(240),
        })
      )
      .max(400)
      .default([]),
    releaseDateTarget: z.string().trim().max(32).nullable().optional(),
    artistNotes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

const partnerMessageSchema = z
  .object({
    messageText: z.string().trim().min(1).max(2000),
    category: z.enum(['GENERAL', 'SUBMISSION', 'ROYALTIES', 'RIGHTS', 'TECHNICAL']).default('GENERAL'),
  })
  .strict();

const partnerPayoutRequestSchema = z
  .object({
    amountFcfa: z.number().int().min(1000).max(50_000_000),
    payoutOperator: z.enum(['AIRTEL_MONEY', 'MOOV_MONEY', 'BANK_IBAN']),
    payoutAccount: z.string().trim().min(4).max(80),
  })
  .strict();

const partnerSettingsUpdateSchema = z
  .object({
    contactEmail: z.string().trim().max(160).optional(),
    contactPhone: z.string().trim().max(40).optional(),
    payoutOperator: z.enum(['AIRTEL_MONEY', 'MOOV_MONEY', 'BANK_IBAN']).optional(),
    payoutAccount: z.string().trim().max(80).optional(),
    taxRegime: z.string().trim().max(80).optional(),
    bio: z.string().trim().max(1000).optional(),
    professionSpecialty: z.string().trim().max(180).optional(),
    city: z.string().trim().max(100).optional(),
    availabilityStatus: z.enum(['AVAILABLE', 'LIMITED', 'BOOKED']).optional(),
    minRateFcfa: z.number().int().min(0).max(100_000_000).optional(),
    maxRateFcfa: z.number().int().min(0).max(100_000_000).optional(),
    pricingPackages: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(60),
            title: z.string().trim().min(2).max(120),
            pricingMode: z.enum(['FIXED', 'RANGE', 'ON_QUOTE']).default('FIXED'),
            priceFcfa: z.number().int().min(0).max(100_000_000),
            maxPriceFcfa: z.number().int().min(0).max(100_000_000).nullable().optional(),
            unitLabel: z.string().trim().max(50).default('par projet'),
            deliveryDays: z.number().int().min(0).max(365).default(0),
            negotiable: z.boolean().default(true),
            details: z.string().trim().max(500).default(''),
          })
          .strict()
      )
      .max(20)
      .optional(),
    commercialTerms: z
      .object({
        paymentDelayOptions: z.array(z.string().trim().max(180)).max(12).default([]),
        volumeDiscountOptions: z.array(z.string().trim().max(180)).max(12).default([]),
        cancellationClauses: z.array(z.string().trim().max(180)).max(12).default([]),
        latePenaltyClauses: z.array(z.string().trim().max(180)).max(12).default([]),
        deliverablesAndRightsClauses: z.array(z.string().trim().max(180)).max(12).default([]),
        customNegotiationNote: z.string().trim().max(800).default(''),
      })
      .strict()
      .optional(),
    legalProfile: z
      .object({
        legalStatus: z.string().trim().max(120).default(''),
        companyOrTradeName: z.string().trim().max(140).default(''),
        registrationNumber: z.string().trim().max(100).default(''),
        businessAddress: z.string().trim().max(200).default(''),
        professionalContact: z.string().trim().max(140).default(''),
        cguText: z.string().trim().max(8000).default(''),
        mentionsLegalesText: z.string().trim().max(6000).default(''),
        privacyAndRightsNotice: z.string().trim().max(4000).default(''),
      })
      .strict()
      .optional(),
    termsAndConditions: z.string().trim().max(2000).optional(),
    equipmentAndSkills: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
    portfolioHighlights: z.array(z.string().trim().min(1).max(180)).max(15).optional(),
    currentPassword: z.string().min(4).max(128).optional(),
    newPassword: z.string().min(6).max(128).optional(),
  })
  .strict();

const trackProductionStatusSchema = z
  .object({
    videoStatus: z.enum(['NO_VIDEO', 'IN_PRODUCTION', 'RELEASED']),
    openForVideoPitch: z.boolean().optional(),
    openForMixOrMaster: z.boolean().optional(),
    productionNotes: z.string().trim().max(600).optional(),
  })
  .strict();

const proDemoCreateSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional(),
    mediaKind: z.enum(['AUDIO', 'VIDEO', 'IMAGE', 'YOUTUBE']),
    mediaUrl: z.string().trim().min(5).max(3_000_000),
    posterUrl: z.string().trim().max(500_000).nullable().optional(),
    mimeType: z.string().trim().min(3).max(80).default('text/html'),
    durationSeconds: z.number().min(0).max(36000).default(0),
    originalSizeBytes: z.number().min(0).max(500_000_000).default(0),
    compressedSizeBytes: z.number().min(0).max(20_000_000).default(0),
    compressionCodec: z.string().trim().max(60).default('OPUS_96K'),
    demoTag: z.string().trim().max(60).optional(),
    waveformPeaks: z.array(z.number().min(0).max(1)).max(64).optional(),
  })
  .strict();

const proAbuseReportCreateSchema = z
  .object({
    reportedPortalId: z.string().trim().min(3).max(120),
    targetKind: z.enum(['PROFILE', 'DEMO', 'COLLABORATION_CHAT', 'REVIEW']).default('PROFILE'),
    targetRefId: z.string().trim().max(120).nullable().optional(),
    category: z.enum([
      'ARNAQUE_PAIEMENT',
      'USURPATION_IDENTITE',
      'VOL_OEUVRE_DROITS',
      'HARCELEMENT_PROPOS',
      'CONTENU_INAPPROPRIE',
      'SPAM_DEMARCHAGE',
    ]),
    details: z.string().trim().min(10).max(1200),
  })
  .strict();

const proInstantOpenCollabSchema = z
  .object({
    targetPortalId: z.string().trim().min(3).max(120),
    trackId: z.string().trim().max(120).nullable().optional(),
    trackTitle: z.string().trim().max(180).nullable().optional(),
    serviceType: z.string().trim().max(160).nullable().optional(),
    sourceCampaignId: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

const proPublicReviewUpsertSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    reliabilityTags: z
      .array(
        z.enum([
          'PONCTUEL',
          'QUALITE_PRO',
          'COMMUNICATION_FLUIDE',
          'TARIFS_TRANSPARENTS',
          'RESPECT_ENGAGEMENTS',
          'RETARD_LIVRAISON',
          'MANQUE_COMMUNICATION',
        ])
      )
      .max(4)
      .default([]),
    comment: z.string().trim().min(8).max(1200),
    collaborationId: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

const proReviewOwnerReplySchema = z
  .object({
    replyText: z.string().trim().min(4).max(1000),
  })
  .strict();

const adminResolveProReportSchema = z
  .object({
    status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED_WARNED', 'RESOLVED_SUSPENDED', 'DISMISSED']),
    adminResolutionNote: z.string().trim().max(800).optional(),
    suspendReportedPortal: z.boolean().optional(),
    hideReportedDemo: z.boolean().optional(),
  })
  .strict();

const proMatchWishCreateSchema = z
  .object({
    targetPortalId: z.string().trim().min(3).max(120),
    targetName: z.string().trim().min(2).max(120).optional(),
    projectScope: z.enum(['SPECIFIC_TRACK', 'FUTURE_PROJECT']).default('FUTURE_PROJECT'),
    trackId: z.string().trim().max(120).nullable().optional(),
    trackTitle: z.string().trim().max(180).nullable().optional(),
    desiredRole: z
      .enum([
        'CLIP_DIRECTION',
        'BEATMAKING',
        'MIX_MASTER',
        'STUDIO_SESSION',
        'CINEMATOGRAPHY',
        'COLOR_GRADING',
        'PHOTO_COVER',
        'BOOKING_PROMO',
        'CHOREOGRAPHY',
        'FEATURING',
        'CUSTOM',
      ])
      .default('CLIP_DIRECTION'),
    customRoleLabel: z.string().trim().max(120).nullable().optional(),
    visibilityMode: z.enum(['NOTIFY_DIRECT', 'DISCREET_MUTUAL_ONLY']).default('NOTIFY_DIRECT'),
    intentNote: z.string().trim().max(600).nullable().optional(),
  })
  .strict();

const proMatchMarkReadSchema = z
  .object({
    notificationId: z.string().trim().max(120).optional(),
  })
  .strict();

const proMatchStartChatSchema = z
  .object({
    openingMessage: z.string().trim().max(1200).optional(),
    proposedBudgetFcfa: z.number().min(0).max(500_000_000).optional(),
  })
  .strict();

const proCollabCreateSchema = z
  .object({
    targetPortalId: z.string().trim().min(4).max(120),
    trackId: z.string().trim().max(120).nullable().optional(),
    trackTitle: z.string().trim().max(180).nullable().optional(),
    serviceType: z.string().trim().min(2).max(160),
    proposedBudgetFcfa: z.number().int().min(0).max(500_000_000),
    deadlineLabel: z.string().trim().max(120).optional(),
    conditionsText: z.string().trim().max(1500).optional(),
    initialMessage: z.string().trim().min(2).max(2000),
    sourceCampaignId: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

const labelRosterCreateSchema = z
  .object({
    artistName: z.string().trim().min(2).max(120),
    stageBio: z.string().trim().max(500).optional(),
    royaltySplitPct: z.number().min(0).max(100).default(50),
    contractStatus: z.enum(['ACTIVE', 'DEVELOPMENT', 'ARCHIVED']).default('ACTIVE'),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

const adminMigratePortalSchema = z
  .object({
    targetPortalId: z.string().trim().min(3).max(120),
  })
  .strict();

const proCollabMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(2000),
    offerAmountFcfa: z.number().int().min(0).max(500_000_000).nullable().optional(),
    actionType: z
      .enum([
        'MESSAGE',
        'COUNTER_OFFER',
        'REQUEST_MORE',
        'DEPOSIT_TERMS',
        'DEADLINE_PROPOSAL',
        'ACCEPTED',
        'DECLINED',
      ])
      .optional(),
  })
  .strict();

const proCollabStatusSchema = z
  .object({
    status: z.enum(['PROPOSED', 'NEGOTIATING', 'ACCEPTED', 'DECLINED', 'COMPLETED']),
    note: z.string().trim().max(600).optional(),
  })
  .strict();

const proAdCampaignCreateSchema = z
  .object({
    headline: z.string().trim().min(4).max(160),
    pitchDescription: z.string().trim().min(10).max(1500),
    targetEntityTypes: z.array(partnerEntityTypeEnum).max(12).optional(),
    audienceScope: z.enum(['PRO_ONLY', 'LISTENERS_ONLY', 'PRO_AND_LISTENERS']).optional(),
    featuredRateFcfa: z.number().int().min(0).max(500_000_000),
    availabilityNote: z.string().trim().min(2).max(160),
    conditionsSummary: z.string().trim().max(1000).default(''),
    budgetFcfa: z.number().int().min(0).max(500_000_000).default(25_000),
    endsAtIso: z.string().trim().max(48).nullable().optional(),
  })
  .strict();

const proAdCampaignPatchSchema = z
  .object({
    status: z.enum(['ACTIVE', 'PAUSED', 'ENDED']),
  })
  .strict();

const proAdCampaignEventSchema = z
  .object({
    metric: z.enum(['IMPRESSION', 'CLICK', 'INQUIRY']),
  })
  .strict();

const bugadaLoginSchema = z
  .object({
    accessCode: z.string().trim().min(3).max(64),
    password: z.string().min(4).max(128),
  })
  .strict();

const adminCreateBugadaAccountSchema = z
  .object({
    accessCode: z.string().trim().min(3).max(64),
    officerName: z.string().trim().min(2).max(120),
    officerRole: z.string().trim().max(140).optional(),
    password: z.string().min(6).max(128),
  })
  .strict();

const bugadaRotatePasswordSchema = z
  .object({
    newPassword: z.string().min(6).max(128),
  })
  .strict();

const bugadaMemberCreateSchema = z
  .object({
    memberName: z.string().trim().min(2).max(140),
    affiliationNumber: z.string().trim().min(2).max(64),
    ipiCode: z.string().trim().max(40).optional(),
    memberRoles: z
      .array(z.enum(['AUTEUR', 'COMPOSITEUR', 'INTERPRETE', 'PRODUCTEUR', 'EDITEUR']))
      .min(1)
      .max(5),
    verificationStatus: z.enum(['VERIFIED', 'PENDING', 'SUSPENDED']).optional(),
    city: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(600).optional(),
  })
  .strict();

const bugadaStatementCreateSchema = z
  .object({
    periodLabel: z.string().trim().min(3).max(80),
  })
  .strict();

const bugadaLiaisonMessageSchema = z
  .object({
    subject: z.string().trim().min(2).max(160),
    body: z.string().trim().min(2).max(2000),
  })
  .strict();

const adminReviewSubmissionSchema = z
  .object({
    decision: z.enum(['APPROVE_PUBLISH', 'REQUEST_CHANGES', 'REJECT']),
    reviewNote: z.string().trim().max(1000).optional(),
    publishedTrackId: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/).optional(),
    masterAudioUrl: z.string().max(2048).optional(),
    audioVariants: z
      .object({
        lossless: z.string().max(2048).optional(),
        opus192: z.string().max(2048).optional(),
        opus128: z.string().max(2048).optional(),
        opus64: z.string().max(2048).optional(),
      })
      .optional(),
  })
  .strict();

const registerSchema = z
  .object({
    email: z.string().email('Adresse e-mail invalide').max(160),
    password: z
      .string()
      .min(10, 'Mot de passe de 10 caractères minimum requis')
      .max(128)
      .regex(/[A-Z]/, 'Au moins une majuscule requise')
      .regex(/[a-z]/, 'Au moins une minuscule requise')
      .regex(/[0-9]/, 'Au moins un chiffre requis'),
    displayName: z.string().min(2).max(80),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().email().max(160),
    password: z.string().min(1).max(128),
  })
  .strict();

const onboardingSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Nom trop court (2 caractères min.)').max(80),
    username: z
      .string()
      .trim()
      .transform((v) => v.toLowerCase().replace(/^@+/, ''))
      .refine((v) => /^[a-z0-9_.]{3,24}$/.test(v), {
        message: 'Le pseudo doit contenir 3 à 24 caractères (a-z, 0-9, _ ou .).',
      }),
    avatarUrl: z
      .string()
      .refine((v) => isValidAvatarPresetId(v), {
        message: 'Avatar pré-enregistré invalide.',
      })
      .optional(),
    preferredGenres: z.array(z.string().trim().min(1).max(40)).min(2).max(10),
    favoriteArtists: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
    acousticEnergy: z.enum(['CALM', 'BALANCED', 'EXPLOSIVE']).default('BALANCED'),
    preferredAudioQuality: z
      .enum([
        'FLAC_LOSSLESS',
        'OPUS_192',
        'OPUS_128',
        'OPUS_64',
        'DATA_SAVER_64K',
        'STANDARD_128K',
        'HIRES_256K',
      ])
      .default('OPUS_128'),
    discoveryMode: z.enum(['LOCAL_SCENE', 'BALANCED', 'BLIND_DISCOVERY']).default('BALANCED'),
  })
  .strict();

const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Nom trop court (2 caractères min.)').max(80).optional(),
    username: z
      .string()
      .trim()
      .transform((v) => v.toLowerCase().replace(/^@+/, ''))
      .refine((v) => /^[a-z0-9_.]{3,24}$/.test(v), {
        message: 'Le pseudo doit contenir 3 à 24 caractères (a-z, 0-9, _ ou .).',
      })
      .optional(),
    avatarUrl: z
      .string()
      .refine((v) => isValidAvatarPresetId(v), {
        message: 'Avatar pré-enregistré invalide.',
      })
      .optional(),
    preferences: z
      .object({
        preferredGenres: z.array(z.string().trim().min(1).max(40)).min(2).max(10).optional(),
        favoriteArtists: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
        acousticEnergy: z.enum(['CALM', 'BALANCED', 'EXPLOSIVE']).optional(),
        preferredAudioQuality: z
          .enum([
            'FLAC_LOSSLESS',
            'OPUS_192',
            'OPUS_128',
            'OPUS_64',
            'DATA_SAVER_64K',
            'STANDARD_128K',
            'HIRES_256K',
          ])
          .optional(),
        discoveryMode: z.enum(['LOCAL_SCENE', 'BALANCED', 'BLIND_DISCOVERY']).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const deactivateAccountSchema = z
  .object({
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

const deleteAccountSchema = z
  .object({
    confirmation: z.string().trim().min(3).max(40),
  })
  .strict();

const playbackSessionCreateSchema = z
  .object({
    trackId: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/),
    trackDurationSec: z.number().int().min(10).max(7200),
    campaignId: z.string().max(80).optional(),
  })
  .strict();

const playbackHeartbeatSchema = z
  .object({
    sessionToken: z.string().min(16).max(256),
  })
  .strict();

const playbackValidateSchema = z
  .object({
    sessionToken: z.string().min(16).max(256),
    reportedSeconds: z.number().min(0).max(7200),
    volumePct: z.number().min(0).max(100),
    isHumanInteraction: z.boolean().optional(),
  })
  .strict();

const missionCompleteSchema = z
  .object({
    campaignId: z.string().min(3).max(80),
    playbackSessionId: z.string().uuid().optional(),
    opinionText: z.string().max(1000).optional(),
  })
  .strict();

const redeemTokensPassSchema = z
  .object({
    planId: z.enum(['PASS_24H', 'PASS_7J', 'PREMIUM_MENSUEL']),
    idempotencyKey: z.string().min(6).max(120),
    directAmountFcfa: z.number().min(0).optional(),
  })
  .strict();

const initiatePaymentSchema = z
  .object({
    planId: z.enum(['PASS_24H', 'PASS_7J', 'PREMIUM_MENSUEL']),
    operator: z.enum(['AIRTEL_MONEY', 'MOOV_MONEY', 'CARD']),
    phone: z.string().max(32).optional(),
    idempotencyKey: z.string().min(6).max(120),
    tokensAmount: z.number().min(0).optional(),
  })
  .strict();

const webhookPaymentSchema = z
  .object({
    providerTxnRef: z.string().min(4).max(120),
    status: z.enum(['CONFIRMED', 'FAILED']),
  })
  .strict();

const downloadTicketCreateSchema = z
  .object({
    trackId: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/),
    quality: z
      .enum([
        'FLAC_LOSSLESS',
        'OPUS_192',
        'OPUS_128',
        'OPUS_64',
        'DATA_SAVER_64K',
        'STANDARD_128K',
        'HIRES_256K',
      ])
      .optional(),
  })
  .strict();

const adminTrackUpsertSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/),
    title: z.string().min(1).max(160),
    artist: z.string().min(1).max(120),
    album: z.string().min(1).max(160).default('Single'),
    category: z.string().min(1).max(80).default('Ntcham'),
    duration: z.number().int().min(10).max(7200).default(180),
    dropStart: z.number().int().min(0).max(7000).default(30),
    dropDuration: z.number().int().min(10).max(60).default(22),
    audioUrl: z.string().max(2048).optional(),
    cover: z.string().max(2048).optional(),
    releaseStatus: z.enum(['PUBLISHED', 'SCHEDULED', 'PENDING', 'DRAFT']).default('PUBLISHED'),
  })
  .strict();

const adminBannerCreateSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/),
    imageUrl: z.string().max(2048),
    placement: z.enum(['TOP', 'BOTTOM', 'BOTH']),
    redirectType: z.enum(['NONE', 'TRACK', 'ALBUM', 'EXTERNAL']),
    externalUrl: z.string().max(2048).optional(),
    active: z.boolean().default(true),
  })
  .strict();

const adminFundSponsorSchema = z
  .object({
    amountTokens: z.number().int().min(1).max(10_000_000),
    idempotencyKey: z.string().min(6).max(120),
    note: z.string().max(240).optional(),
  })
  .strict();

const claimSingleDeviceSchema = z
  .object({
    deviceFingerprint: z.string().trim().min(6).max(120),
    deviceLabel: z.string().trim().min(2).max(140),
    sessionId: z.string().trim().min(6).max(120),
    forceTakeover: z.boolean().optional(),
    forceResend: z.boolean().optional(),
  })
  .strict();

const offlineSyncBatchSchema = z
  .object({
    events: z
      .array(
        z
          .object({
            eventId: z.string().min(6).max(120),
            action: z.enum(['play', 'like', 'unlike', 'loop', 'complete', 'skip', 'recommend']),
            trackId: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/),
            timestamp: z.string().max(64),
            durationPlayedSeconds: z.number().min(0).max(7200).optional(),
            masterVolumePct: z.number().min(0).max(100).optional(),
            ecgValue: z.number().min(0).max(5).optional(),
            deviceFingerprint: z.string().trim().max(120).optional(),
            listenedOffline: z.boolean().optional(),
            streamCategory: z.enum(['ORGANIC_STREAM', 'SPONSORED_STREAM']).optional(),
          })
          .strict()
      )
      .max(100),
  })
  .strict();

const superAdminGuardiansSchema = z
  .object({
    guardians: z
      .array(
        z
          .object({
            email: z.string().trim().email().max(180),
            label: z.string().trim().max(48).optional(),
          })
          .strict()
      )
      .length(4),
  })
  .strict();

const superAdminTotpVerifySchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, 'Code TOTP à 6 chiffres requis.'),
  })
  .strict();

const superAdminChallengeSchema = z
  .object({
    targetEmail: z.string().trim().email().max(180),
  })
  .strict();

const superAdminPromoteConfirmSchema = z
  .object({
    targetEmail: z.string().trim().email().max(180),
    challengeId: z.string().trim().min(8).max(128).optional(),
    twoFactorCode: z.string().trim().regex(/^\d{6}$/, 'Code 2FA à 6 chiffres requis.'),
    masterKey32: z.string().trim().min(32).max(48),
  })
  .strict();

const SUPER_ADMIN_GOD_USER_ID = '5e9403ba-0aac-48e1-adf4-1ee26f500af0';
const SERVER_BOOT_BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  `drop-boot-${Date.now()}`;

const adminCloseRoyaltySchema = z
  .object({
    periodCode: z.string().regex(/^\d{4}-\d{2}$/),
    rightsPoolCentimes: z.number().int().min(0).max(1_000_000_000_000),
    previousEscrowCarryOverCentimes: z.number().int().min(0).default(0),
  })
  .strict();

// ============================================================================
// ÉTAT CATALOGUE SERVEUR (HYDRATÉ DEPUIS SUPABASE + FILTRE STRICT PUBLISHED)
// ============================================================================

let catalogCache: AlbumNode[] = structuredClone(REAL_CATALOGUE_SEED);
let catalogVersion = 1;
const sseClients = new Set<Response>();

function broadcastLightweightSse(type: string, entityId?: string) {
  catalogVersion += 1;
  // Diffusion ultra-légère : JAMAIS tout le catalogue dans un paquet SSE !
  const payload = `data: ${JSON.stringify({
    type,
    entityId: entityId ?? null,
    version: catalogVersion,
    timestamp: new Date().toISOString(),
  })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function broadcastFeedSse(type: string, payload: unknown) {
  const frame = `data: ${JSON.stringify({
    type,
    payload,
    timestamp: new Date().toISOString(),
  })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function filterPublishedCatalog(albums: AlbumNode[]): AlbumNode[] {
  return albums
    .map((alb) => ({
      ...alb,
      tracks: alb.tracks.filter(
        (t) => !t.releaseStatus || t.releaseStatus === 'PUBLISHED'
      ),
    }))
    .filter((alb) => alb.tracks.length > 0);
}

export async function hydrateServerCatalogFromSupabase(): Promise<void> {
  const rows = await fetchSupabaseTracks(true);
  if (rows.length === 0) return;

  const grouped = new Map<string, AlbumNode>();
  for (const track of rows) {
    const key = `${track.artist.toLowerCase()}::${(track.album || 'Single').toLowerCase()}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.tracks.push(track);
    } else {
      grouped.set(key, {
        id: `alb-${key.replace(/[^a-z0-9]+/g, '-').slice(0, 48)}`,
        artist: track.artist,
        albumTitle: track.album || 'Single',
        category: track.category || 'Ntcham',
        year: '2026',
        tracks: [track],
      });
    }
  }
  catalogCache = Array.from(grouped.values());
}

// ============================================================================
// FACTORY EXPRESS SÉCURISÉE ZERO-TRUST (TESTABLE PAR SUPERTEST)
// ============================================================================

export function createDropApiApp(): express.Express {
  const env = getServerEnv();
  const app = express();
  const {
    globalApiRateLimiter,
    authRateLimiter,
    financialRateLimiter,
    uploadRateLimiter,
  } = createApiRateLimiters();

  fs.mkdirSync(env.storageRoot, { recursive: true });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestObservabilityMiddleware);
  app.use(createHelmetMiddleware());
  app.use(permissionsPolicyMiddleware);
  app.use(createCorsMiddleware());

  // Limite JSON stricte de 256 Ko par défaut (anti-DoS sur /api/auth/*, paiements, tokens),
  // étendue à 2 Mo uniquement pour les routes portant des notes vocales ou logos WebP 512x512.
  const strictJsonParser = express.json({
    limit: '256kb',
    verify(req, _res, buf) {
      (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  });
  const mediaPayloadJsonParser = express.json({
    limit: '2mb',
    verify(req, _res, buf) {
      (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  });
  app.use((req, res, next) => {
    if (/^\/api\/(feed\/posts|partner\/|admin\/partner-portals)/.test(req.path)) {
      mediaPayloadJsonParser(req, res, next);
      return;
    }
    strictJsonParser(req, res, next);
  });
  app.use(prototypePollutionGuard);

  // En-têtes anti-cache sur les API JSON (mais PAS sur /api/media/* qui gère son propre Cache-Control)
  app.use('/api', (req, res, next) => {
    if (!req.path.startsWith('/media/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  app.use('/api', globalApiRateLimiter);

  // --------------------------------------------------------------------------
  // 1. SANTÉ & OBSERVABILITÉ RÉELLE
  // --------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'drop-api',
      timestamp: new Date().toISOString(),
      infra: getDistributedInfraStatus(),
    });
  });

  app.post('/api/telemetry/client-error', (req, res) => {
    const body =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const scope = typeof body.scope === 'string' ? body.scope.slice(0, 80) : 'App';
    const message =
      typeof body.message === 'string' && body.message.trim().length > 0
        ? body.message.trim().slice(0, 280)
        : 'Client error';
    const stack = typeof body.stack === 'string' ? body.stack.slice(0, 1200) : undefined;
    const route = typeof body.route === 'string' ? body.route.slice(0, 160) : '/';
    const requestId = (req as Request & { requestId?: string }).requestId;

    emitStructuredLog({
      level: 'error',
      event: 'client_runtime_error',
      requestId,
      path: route,
      message: `[${scope}] ${message}`,
      meta: { scope, route },
    });
    enqueueCriticalServerlessWrite(
      'observability.client_error_sentry',
      reportErrorToSentryIfConfigured({
        message: `[Client:${scope}] ${message}`,
        stack,
        requestId,
        path: route,
        tags: { origin: 'client-error-boundary', scope },
      })
    );

    res.status(202).json({ status: 'accepted', requestId });
  });

  app.get('/api/plans', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      plans: Object.values(UNIFIED_PLANS),
    });
  });

  app.get('/api/admin/telemetry', requireAuth, requireAdmin, async (_req, res) => {
    const startMs = performance.now();
    let supabaseReachable = false;
    let supabaseLatencyMs: number | null = null;
    const sb = getServerSupabase();
    if (sb) {
      try {
        const { error } = await sb.from('tracks').select('id').limit(1);
        supabaseReachable = !error;
        supabaseLatencyMs = Math.round(performance.now() - startMs);
      } catch {
        supabaseReachable = false;
      }
    }

    const mem = process.memoryUsage();
    const ffmpegAvailable = await isFfmpegAvailable();

    res.status(200).json({
      status: 'ok',
      measuredAtIso: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
      memoryHeapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      supabaseConfigured: Boolean(sb),
      supabaseReachable,
      supabaseLatencyMs,
      ffmpegAvailable,
      sseConnectedClients: sseClients.size,
      catalogVersion,
      infra: getDistributedInfraStatus(),
      securityAudit: getSecurityAuditStats(),
      recentAuditLogs: getRecentSecurityAuditLogs(25),
    });
  });

  // --------------------------------------------------------------------------
  // 2. AUTHENTIFICATION & SESSIONS (RATE-LIMITED, ZÉRO MASS ASSIGNMENT)
  // --------------------------------------------------------------------------
  const isPasswordAuthBlockedInProd = () =>
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

  app.post('/api/auth/register', authRateLimiter, validateBody(registerSchema), async (req, res) => {
    if (isPasswordAuthBlockedInProd()) {
      recordSecurityAudit({
        action: 'AUTH_REGISTER_DENIED',
        ip: req.ip,
        outcome: 'DENY',
        metadata: { reason: 'EMAIL_AUTH_DISABLED_IN_PROD' },
      });
      res.status(403).json({
        status: 'error',
        code: 'EMAIL_AUTH_DISABLED',
        message: 'L’inscription par email est désactivée : utilisez « Continuer avec Google » sur DROP.',
      });
      return;
    }
    const result = await registerUserAccount(req.body);
    if (!result.success) {
      recordSecurityAudit({
        action: 'AUTH_REGISTER_DENIED',
        ip: req.ip,
        outcome: 'DENY',
        metadata: { reason: result.error },
      });
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    recordSecurityAudit({
      actorId: result.user.id,
      actorRole: result.user.role,
      action: 'AUTH_REGISTER_OK',
      ip: req.ip,
      outcome: 'ALLOW',
    });
    res.status(201).json({ status: 'ok', user: result.user, accessToken: result.accessToken });
  });

  app.post('/api/auth/login', authRateLimiter, validateBody(loginSchema), async (req, res) => {
    if (isPasswordAuthBlockedInProd()) {
      recordSecurityAudit({
        action: 'AUTH_LOGIN_FAILED',
        ip: req.ip,
        outcome: 'DENY',
        metadata: { reason: 'EMAIL_AUTH_DISABLED_IN_PROD' },
      });
      res.status(403).json({
        status: 'error',
        code: 'EMAIL_AUTH_DISABLED',
        message: 'La connexion par email/mot de passe est désactivée : utilisez « Continuer avec Google » sur DROP.',
      });
      return;
    }
    const result = await authenticateUserAccount(req.body);
    if (!result.success) {
      recordSecurityAudit({
        action: 'AUTH_LOGIN_FAILED',
        ip: req.ip,
        outcome: 'DENY',
      });
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    recordSecurityAudit({
      actorId: result.user.id,
      actorRole: result.user.role,
      action: 'AUTH_LOGIN_OK',
      ip: req.ip,
      outcome: 'ALLOW',
    });
    res.status(200).json({ status: 'ok', user: result.user, accessToken: result.accessToken });
  });

  app.get('/api/auth/me', requireAuth, async (req, res) => {
    const baseUser = req.authUser!;
    await ensureUserEconomyHydrated(baseUser.id);
    const localProfile = getLocalOnboardingProfile(baseUser.id);
    const user = localProfile
      ? (() => {
          const cooldown = computeUsernameCooldown(localProfile.usernameUpdatedAtIso);
          return {
            ...baseUser,
            displayName: localProfile.displayName,
            username: localProfile.username,
            avatarUrl: localProfile.avatarUrl,
            onboardingCompleted: localProfile.onboardingCompleted,
            accountStatus: localProfile.accountStatus,
            deactivatedAtIso: localProfile.deactivatedAtIso,
            usernameUpdatedAtIso: localProfile.usernameUpdatedAtIso,
            nextUsernameChangeAtIso: cooldown.nextUsernameChangeAtIso,
            canChangeUsername: cooldown.canChangeUsername,
            preferences: localProfile.preferences,
          };
        })()
      : baseUser;
    const activeSubscription = getUserActiveSubscription(user.id);
    const effectivePlanId = getUserEffectivePlanId(user.id, Date.now(), user.role);
    const wallet = getOrCreateServerUserWallet(user.id);
    const badgeState = await getUserBlueBadgeState(user.id, user.role);
    res.status(200).json({
      status: 'ok',
      user: {
        ...user,
        blueBadgeVerified: badgeState.blueBadgeVerified,
        blueBadgeStatus: badgeState.blueBadgeStatus,
      },
      effectivePlanId,
      activeSubscription,
      wallet,
    });
  });

  // Option séparée Badge Bleu Vérifié (indépendante de l'abonnement Premium classique)
  app.post(
    '/api/auth/blue-badge/request',
    requireAuth,
    validateBody(userBlueBadgeRequestSchema),
    async (req, res) => {
      const state = await requestOrActivateUserBlueBadge({
        userId: req.authUser!.id,
        activateImmediately: Boolean(req.body.activateImmediately),
      });
      res.status(200).json({ status: 'ok', ...state });
    }
  );

  app.patch(
    '/api/admin/users/:userId/blue-badge',
    requireAuth,
    requireAdmin,
    validateBody(adminUserBlueBadgeSchema),
    async (req, res) => {
      const targetUserId = String(req.params.userId || '').trim();
      if (!targetUserId) {
        res.status(400).json({ status: 'error', message: 'Identifiant utilisateur requis.' });
        return;
      }
      const state = await setUserBlueBadgeByAdmin(targetUserId, req.body.verified);
      res.status(200).json({ status: 'ok', userId: targetUserId, ...state });
    }
  );

  app.get('/api/auth/username-available', requireAuth, async (req, res) => {
    const raw = String(req.query.username || '');
    const result = await checkUsernameAvailability(raw, req.authUser!.id);
    res.status(200).json({ status: 'ok', ...result });
  });

  const clampAudioQualityForUser = (
    rawQuality: string | undefined,
    userId: string,
    role: string
  ) => {
    const isPremiumOrAdmin =
      role === 'ADMIN' || getUserEffectivePlanId(userId, Date.now(), role) !== 'FREE';
    if (!rawQuality) return undefined;
    if (
      !isPremiumOrAdmin &&
      (rawQuality === 'FLAC_LOSSLESS' ||
        rawQuality === 'OPUS_192' ||
        rawQuality === 'HIRES_256K')
    ) {
      return 'OPUS_128' as const;
    }
    return rawQuality;
  };

  app.post(
    '/api/auth/onboarding',
    requireAuth,
    validateBody(onboardingSchema),
    async (req, res) => {
      const authUser = req.authUser!;
      const clampedQuality = clampAudioQualityForUser(
        req.body.preferredAudioQuality,
        authUser.id,
        authUser.role
      );
      const result = await saveUserOnboardingProfile({
        userId: authUser.id,
        email: authUser.email,
        avatarUrl: req.body.avatarUrl ?? DEFAULT_AVATAR_PRESET_ID,
        displayName: req.body.displayName,
        username: req.body.username,
        preferences: {
          preferredGenres: req.body.preferredGenres,
          favoriteArtists: req.body.favoriteArtists,
          acousticEnergy: req.body.acousticEnergy,
          preferredAudioQuality: (clampedQuality ?? 'OPUS_128') as typeof req.body.preferredAudioQuality,
          discoveryMode: req.body.discoveryMode,
        },
      });
      if (!result.success) {
        res.status(result.statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }
      recordSecurityAudit({
        actorId: authUser.id,
        actorRole: authUser.role,
        action: 'AUTH_ONBOARDING_COMPLETED',
        targetResource: result.profile.username,
        ip: req.ip,
        outcome: 'ALLOW',
      });
      res.status(200).json({
        status: 'ok',
        user: {
          ...authUser,
          displayName: result.profile.displayName,
          username: result.profile.username,
          avatarUrl: result.profile.avatarUrl,
          onboardingCompleted: true,
          usernameUpdatedAtIso: result.profile.usernameUpdatedAtIso,
          nextUsernameChangeAtIso: result.profile.nextUsernameChangeAtIso,
          canChangeUsername: result.profile.canChangeUsername,
          preferences: result.profile.preferences,
        },
      });
    }
  );

  app.patch(
    '/api/auth/profile',
    requireAuth,
    validateBody(updateProfileSchema),
    async (req, res) => {
      const authUser = req.authUser!;
      const localProfile = getLocalOnboardingProfile(authUser.id);
      const currentPrefs = localProfile?.preferences ??
        authUser.preferences ?? {
          preferredGenres: [],
          favoriteArtists: [],
          acousticEnergy: 'BALANCED' as const,
          preferredAudioQuality: 'STANDARD_128K' as const,
          discoveryMode: 'BALANCED' as const,
        };

      const clampedPrefs = req.body.preferences
        ? {
            ...req.body.preferences,
            ...(req.body.preferences.preferredAudioQuality
              ? {
                  preferredAudioQuality: clampAudioQualityForUser(
                    req.body.preferences.preferredAudioQuality,
                    authUser.id,
                    authUser.role
                  ),
                }
              : {}),
          }
        : undefined;

      const result = await updateUserProfileSecure({
        userId: authUser.id,
        email: authUser.email,
        currentDisplayName: localProfile?.displayName ?? authUser.displayName,
        currentUsername: localProfile?.username ?? authUser.username ?? null,
        currentAvatarUrl: localProfile?.avatarUrl ?? authUser.avatarUrl ?? null,
        currentUsernameUpdatedAtIso:
          localProfile?.usernameUpdatedAtIso ?? authUser.usernameUpdatedAtIso ?? null,
        currentPreferences: currentPrefs,
        displayName: req.body.displayName,
        username: req.body.username,
        avatarUrl: req.body.avatarUrl,
        preferences: clampedPrefs,
      });

      if (!result.success) {
        res.status(result.statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
          nextUsernameChangeAtIso: result.nextUsernameChangeAtIso,
          daysRemaining: result.daysRemaining,
        });
        return;
      }

      recordSecurityAudit({
        actorId: authUser.id,
        actorRole: authUser.role,
        action: 'AUTH_PROFILE_UPDATED',
        targetResource: result.profile.username ?? authUser.id,
        ip: req.ip,
        outcome: 'ALLOW',
      });

      res.status(200).json({
        status: 'ok',
        user: {
          ...authUser,
          displayName: result.profile.displayName,
          username: result.profile.username,
          avatarUrl: result.profile.avatarUrl,
          onboardingCompleted: true,
          usernameUpdatedAtIso: result.profile.usernameUpdatedAtIso,
          nextUsernameChangeAtIso: result.profile.nextUsernameChangeAtIso,
          canChangeUsername: result.profile.canChangeUsername,
          preferences: result.profile.preferences,
        },
      });
    }
  );

  app.post(
    '/api/auth/account/deactivate',
    requireAuth,
    validateBody(deactivateAccountSchema),
    async (req, res) => {
      const authUser = req.authUser!;
      const result = await deactivateOwnAccount({
        userId: authUser.id,
        email: authUser.email,
        displayName: authUser.displayName,
      });
      if (!result.success) {
        res.status(result.statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }
      recordSecurityAudit({
        actorId: authUser.id,
        actorRole: authUser.role,
        action: 'AUTH_ACCOUNT_DEACTIVATED',
        ip: req.ip,
        outcome: 'ALLOW',
        metadata: req.body.reason ? { hasReason: true } : undefined,
      });
      res.status(200).json({
        status: 'ok',
        accountStatus: 'DEACTIVATED',
        deactivatedAtIso: result.deactivatedAtIso,
      });
    }
  );

  app.post(
    '/api/auth/account/reactivate',
    requireAuth,
    validateBody(z.object({}).strict()),
    async (req, res) => {
      const authUser = req.authUser!;
      const result = await reactivateOwnAccount({ userId: authUser.id });
      if (!result.success) {
        res.status(result.statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }
      recordSecurityAudit({
        actorId: authUser.id,
        actorRole: authUser.role,
        action: 'AUTH_ACCOUNT_REACTIVATED',
        ip: req.ip,
        outcome: 'ALLOW',
      });
      res.status(200).json({ status: 'ok', accountStatus: 'ACTIVE' });
    }
  );

  app.delete(
    '/api/auth/account',
    requireAuth,
    validateBody(deleteAccountSchema),
    async (req, res) => {
      const authUser = req.authUser!;
      const localProfile = getLocalOnboardingProfile(authUser.id);
      const effectiveUsername = localProfile?.username ?? authUser.username ?? null;
      const provided = String(req.body.confirmation || '').trim();
      const matchesKeyword = provided.toUpperCase() === 'SUPPRIMER';
      const matchesHandle =
        Boolean(effectiveUsername) &&
        provided.toLowerCase() === `@${effectiveUsername!.toLowerCase()}`;

      if (!matchesKeyword && !matchesHandle) {
        res.status(400).json({
          status: 'error',
          code: 'CONFIRMATION_REQUIRED',
          message: effectiveUsername
            ? `Saisissez "SUPPRIMER" ou "@${effectiveUsername}" pour confirmer la suppression définitive.`
            : 'Saisissez "SUPPRIMER" pour confirmer la suppression définitive.',
        });
        return;
      }

      const result = await deleteOwnAccountPermanently({ userId: authUser.id });
      if (!result.success) {
        res.status(result.statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }

      recordSecurityAudit({
        actorId: authUser.id,
        actorRole: authUser.role,
        action: 'AUTH_ACCOUNT_DELETED_PERMANENTLY',
        ip: req.ip,
        outcome: 'ALLOW',
      });

      res.status(200).json({
        status: 'ok',
        deleted: true,
        message: 'Votre compte et vos données personnelles ont été supprimés.',
      });
    }
  );

  app.post('/api/auth/logout', requireAuth, async (req, res) => {
    const deviceFp =
      typeof req.body?.deviceFingerprint === 'string'
        ? req.body.deviceFingerprint
        : undefined;
    const isLocalOnly = req.body?.localOnly === true;
    if (!isLocalOnly) {
      logoutUserGlobally(req.authUser!.id);
    }
    await releaseSingleDeviceSession(req.authUser!.id, deviceFp);
    await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: [
        {
          category: 'AUTH',
          eventType: 'USER_LOGOUT',
          label: isLocalOnly ? 'Déconnexion de cet appareil' : 'Déconnexion globale du compte',
          screenName: 'Compte',
        },
      ],
    });
    recordSecurityAudit({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: isLocalOnly ? 'AUTH_LOGOUT_LOCAL_DEVICE' : 'AUTH_LOGOUT_GLOBAL',
      ip: req.ip,
      outcome: 'ALLOW',
    });
    res.status(200).json({
      status: 'ok',
      message: isLocalOnly
        ? 'Session locale déconnectée sans affecter les autres appareils.'
        : 'Toutes les sessions ont été révoquées.',
    });
  });

  // Exclusivité mono-appareil stricte : on n'interrompt JAMAIS une session active sans validation expresse de l'appareil connecté
  app.post(
    '/api/auth/session/claim',
    requireAuth,
    validateBody(claimSingleDeviceSchema),
    async (req, res) => {
      const result = await claimSingleDeviceSession({
        userId: req.authUser!.id,
        deviceFingerprint: req.body.deviceFingerprint,
        deviceLabel: req.body.deviceLabel,
        sessionId: req.body.sessionId,
        forceResend: Boolean(req.body.forceResend),
      });

      if (!result.ok) {
        recordSecurityAudit({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'SESSION_HANDOVER_REQUESTED',
          targetResource: result.activeDevice.deviceFingerprint,
          ip: req.ip,
          outcome: 'ALLOW',
          metadata: {
            requestId: result.requestId,
            activeDeviceLabel: result.activeDevice.deviceLabel,
            requestingDeviceLabel: req.body.deviceLabel,
          },
        });
        res.status(409).json({
          status: 'approval_required',
          code: result.code,
          requestId: result.requestId,
          expiresAtIso: result.expiresAtIso,
          message:
            'Ce compte est déjà connecté sur un autre appareil. Une demande de confirmation vient d’être envoyée à l’appareil connecté.',
          activeDevice: result.activeDevice,
        });
        return;
      }

      res.status(200).json({
        status: 'ok',
        activeSessionId: result.activeSessionId,
      });
    }
  );

  // Décision EXPRESSE prise UNIQUEMENT par l'appareil déjà connecté (APPROVE ou DENY)
  app.post(
    '/api/auth/session/handover-decide',
    requireAuth,
    validateBody(handoverDecideSchema),
    async (req, res) => {
      const result = await decideSessionHandoverByOwner({
        userId: req.authUser!.id,
        ownerDeviceFingerprint: req.body.deviceFingerprint,
        ownerSessionId: req.body.sessionId,
        requestId: req.body.requestId,
        decision: req.body.decision,
      });

      if (!result.ok) {
        const statusCode = result.code === 'NOT_ACTIVE_OWNER' ? 403 : 404;
        res.status(statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }

      recordSecurityAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action:
          result.decision === 'APPROVE'
            ? 'SESSION_HANDOVER_APPROVED_BY_OWNER'
            : 'SESSION_HANDOVER_DENIED_BY_OWNER',
        targetResource: result.requestingDeviceFingerprint,
        ip: req.ip,
        outcome: result.decision === 'APPROVE' ? 'ALLOW' : 'DENY',
        metadata: {
          requestId: result.requestId,
          newDeviceLabel: result.newDeviceLabel,
        },
      });

      res.status(200).json({
        status: 'ok',
        decision: result.decision,
        requestId: result.requestId,
        newDeviceLabel: result.newDeviceLabel,
      });
    }
  );

  // Consulté par le nouvel appareil en attente de la validation de l'appareil connecté
  app.get('/api/auth/session/handover-status', requireAuth, async (req, res) => {
    const requestId = String(req.query.requestId || '').trim();
    const deviceFingerprint = String(req.query.deviceFingerprint || '').trim();
    const sessionId = String(req.query.sessionId || '').trim();
    if (!requestId || !deviceFingerprint || !sessionId) {
      res.status(400).json({ status: 'error', message: 'Paramètres de suivi incomplets.' });
      return;
    }
    const result = await getHandoverStatusForRequester({
      userId: req.authUser!.id,
      requestId,
      deviceFingerprint,
      sessionId,
    });
    res.status(200).json({
      ok: true,
      status: result.status,
      activeDeviceLabel: result.activeDeviceLabel,
    });
  });

  app.post(
    '/api/auth/session/handover-cancel',
    requireAuth,
    validateBody(handoverCancelSchema),
    async (req, res) => {
      await cancelPendingHandoverByRequester({
        userId: req.authUser!.id,
        requestId: req.body.requestId,
        deviceFingerprint: req.body.deviceFingerprint,
      });
      res.status(200).json({ status: 'ok' });
    }
  );

  app.get('/api/auth/session/verify', requireAuth, async (req, res) => {
    const deviceFingerprint = String(req.query.deviceFingerprint || '').trim();
    const sessionId = String(req.query.sessionId || '').trim();
    if (!deviceFingerprint || !sessionId) {
      res.status(400).json({ status: 'error', message: 'Paramètres de session incomplets.' });
      return;
    }

    const result = await verifySingleDeviceSession({
      userId: req.authUser!.id,
      deviceFingerprint,
      sessionId,
    });

    if (!result.active) {
      res.status(409).json({
        status: 'displaced',
        active: false,
        code: result.code,
        newDeviceLabel: result.newDeviceLabel,
        message: `Session transférée avec votre accord vers ${result.newDeviceLabel}.`,
      });
      return;
    }

    res.status(200).json({
      status: 'ok',
      active: true,
      pendingHandover: result.pendingHandover,
    });
  });

  // Télémétrie matérielle réelle de l'appareil connecté (zéro appareil fictif)
  app.post(
    '/api/auth/device-heartbeat',
    requireAuth,
    validateBody(deviceHeartbeatSchema),
    async (req, res) => {
      const vercelCity =
        typeof req.headers['x-vercel-ip-city'] === 'string'
          ? req.headers['x-vercel-ip-city']
          : undefined;
      const vercelCountry =
        typeof req.headers['x-vercel-ip-country'] === 'string'
          ? req.headers['x-vercel-ip-country']
          : undefined;
      const forwardedIp =
        typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for']
          : req.ip;

      const device = await recordUserDeviceHeartbeat({
        userId: req.authUser!.id,
        userEmail: req.authUser!.email,
        input: req.body,
        rawIp: forwardedIp,
        vercelCity,
        vercelCountry,
      });

      res.status(200).json({ status: 'ok', device });
    }
  );

  // Briefing de bienvenue Acteur DROP (résumé activité, jours d'absence, classement, points)
  app.get('/api/auth/welcome-briefing', requireAuth, async (req, res) => {
    const briefing = await getWelcomeBriefingSnapshot(req.authUser!.id);
    res.status(200).json({ status: 'ok', briefing });
  });

  app.post(
    '/api/auth/welcome-briefing/ack',
    requireAuth,
    validateBody(welcomeAckSchema),
    async (req, res) => {
      await acknowledgeWelcomeBriefing(
        req.authUser!.id,
        req.body.appliedPoints,
        req.body.currentRank
      );
      res.status(200).json({ status: 'ok' });
    }
  );

  app.post(
    '/api/auth/influence-event',
    requireAuth,
    validateBody(influenceEventSchema),
    async (req, res) => {
      const result = await awardUserInfluencePoints(req.authUser!.id, req.body.action);
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  // --------------------------------------------------------------------------
  // 3. CATALOGUE PAGINÉ & ÉVÉNEMENTS SSE LÉGERS
  // --------------------------------------------------------------------------
  app.get('/api/catalogue', optionalAuth, (req, res) => {
    const isAdmin = req.authUser?.role === 'ADMIN';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const visible = isAdmin ? catalogCache : filterPublishedCatalog(catalogCache);
    const page = visible.slice(offset, offset + limit);

    res.status(200).json({
      status: 'ok',
      version: catalogVersion,
      totalAlbums: visible.length,
      limit,
      offset,
      hasData: page.length > 0,
      catalogue: page,
    });
  });

  app.get('/api/catalogue/search', optionalAuth, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    if (!q || q.length > 100) {
      res.status(200).json({ status: 'ok', tracks: [] });
      return;
    }
    const visible = req.authUser?.role === 'ADMIN' ? catalogCache : filterPublishedCatalog(catalogCache);
    const matches: Track[] = [];
    for (const alb of visible) {
      for (const t of alb.tracks) {
        if (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        ) {
          matches.push(t);
          if (matches.length >= limit) break;
        }
      }
      if (matches.length >= limit) break;
    }
    res.status(200).json({ status: 'ok', count: matches.length, tracks: matches });
  });

  // --------------------------------------------------------------------------
  // 4B. FIL SOCIAL & STATUTS ÉPHÉMÈRES 4 H (MULTI-UTILISATEURS SUPABASE + MODÉRATION)
  // --------------------------------------------------------------------------
  app.get('/api/feed/posts', async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 60));
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : null;
    const page = await listSharedSocialPostsPaginated(limit, cursor);
    res.status(200).json({
      status: 'ok',
      posts: page.posts,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    });
  });

  app.post('/api/feed/posts', requireAuth, async (req, res) => {
    const rawPost =
      req.body && typeof req.body.post === 'object' && req.body.post !== null
        ? (req.body.post as Record<string, unknown>)
        : (req.body as Record<string, unknown>);
    const autoCheck = evaluateContentAutoModeration(String(rawPost.caption || ''));
    if (!autoCheck.allowed) {
      recordModerationDecision({
        actorName: 'Auto-Modération DROP',
        automated: true,
        targetType: 'FEED_POST',
        targetId: req.authUser!.id,
        action: 'AUTO_BLOCKED',
        summary: autoCheck.reason || 'Publication bloquée automatiquement',
      });
      res.status(400).json({ status: 'error', code: 'AUTO_MODERATED', message: autoCheck.reason });
      return;
    }
    const created = await createSharedSocialPost({
      rawPost,
      authUser: {
        id: req.authUser!.id,
        displayName: req.authUser!.displayName,
        username: req.authUser!.username,
      },
    });
    broadcastFeedSse('POST_CREATED', created);
    const createdTrackTitle =
      typeof created.target?.title === 'string'
        ? created.target.title
        : typeof created.target?.trackTitle === 'string'
          ? created.target.trackTitle
          : null;
    const createdArtistName =
      typeof created.target?.artist === 'string'
        ? created.target.artist
        : typeof created.target?.artistName === 'string'
          ? created.target.artistName
          : null;
    await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: [
        {
          category: 'REACT',
          eventType: 'REACT_POST_PUBLISHED',
          label: createdTrackTitle
            ? `Publication React. sur « ${createdTrackTitle} »`
            : 'Publication d’un React.',
          screenName: 'React.',
          targetId: created.id,
          targetLabel: createdTrackTitle
            ? `${createdTrackTitle}${createdArtistName ? ` — ${createdArtistName}` : ''}`
            : created.caption?.slice(0, 80) || 'React.',
        },
      ],
    });
    res.status(201).json({ status: 'ok', post: created });
  });

  app.post('/api/feed/posts/:postId/react', requireAuth, async (req, res) => {
    const action = String(req.body?.action || '').toUpperCase();
    if (!['LIKE', 'DISLIKE', 'REDROP', 'COMMENT', 'COMMENT_LIKE'].includes(action)) {
      res.status(400).json({ status: 'error', message: 'Action sociale invalide.' });
      return;
    }
    if (action === 'COMMENT' && typeof req.body?.body === 'string') {
      const autoCheck = evaluateContentAutoModeration(req.body.body);
      if (!autoCheck.allowed) {
        recordModerationDecision({
          actorName: 'Auto-Modération DROP',
          automated: true,
          targetType: 'FEED_COMMENT',
          targetId: String(req.params.postId || ''),
          action: 'AUTO_BLOCKED',
          summary: autoCheck.reason || 'Commentaire bloqué automatiquement',
        });
        res.status(400).json({ status: 'error', code: 'AUTO_MODERATED', message: autoCheck.reason });
        return;
      }
    }
    const u = req.authUser!;
    const handle = u.username ? `@${u.username.replace(/^@+/, '')}` : '@auditeur';
    const result = await reactToSharedSocialPost({
      postId: String(req.params.postId || ''),
      actor: {
        id: u.id,
        name: u.displayName || 'Auditeur DROP',
        handle,
        avatar: (u.displayName || 'DR').slice(0, 2).toUpperCase(),
      },
      action: action as 'LIKE' | 'DISLIKE' | 'REDROP' | 'COMMENT' | 'COMMENT_LIKE',
      body: typeof req.body?.body === 'string' ? req.body.body : undefined,
      voiceNoteUrl: typeof req.body?.voiceNoteUrl === 'string' ? req.body.voiceNoteUrl : undefined,
      voiceDurationSec:
        typeof req.body?.voiceDurationSec === 'number' ? req.body.voiceDurationSec : undefined,
      voiceWaveformPeaks: Array.isArray(req.body?.voiceWaveformPeaks)
        ? (req.body.voiceWaveformPeaks as number[])
        : undefined,
      parentId: typeof req.body?.parentId === 'string' ? req.body.parentId : null,
      commentId: typeof req.body?.commentId === 'string' ? req.body.commentId : undefined,
      quote: typeof req.body?.quote === 'string' ? req.body.quote : undefined,
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }
    broadcastFeedSse('POST_UPDATED', result.post);
    const hasVoice = Boolean(req.body?.voiceNoteUrl);
    const reactActionLabel =
      action === 'COMMENT'
        ? hasVoice
          ? 'Commentaire vocal publié sur React.'
          : 'Commentaire publié sur React.'
        : action === 'LIKE'
          ? 'J’aime sur une publication React.'
          : action === 'DISLIKE'
            ? 'Je n’aime pas sur une publication React.'
            : action === 'REDROP'
              ? 'ReDrop / partage d’une publication React.'
              : 'J’aime sur un commentaire React.';
    await recordUserActivityEvents({
      userId: u.id,
      userEmail: u.email ?? null,
      userName: u.displayName ?? null,
      events: [
        {
          category: 'REACT',
          eventType: action === 'COMMENT' && hasVoice ? 'REACT_VOICE_COMMENT' : `REACT_${action}`,
          label: reactActionLabel,
          screenName: 'React.',
          targetId: result.post.id,
          targetLabel:
            (typeof result.post.target?.title === 'string' ? result.post.target.title : null) ||
            result.post.caption?.slice(0, 80) ||
            result.post.id,
        },
      ],
    });
    res.status(200).json({ status: 'ok', post: result.post });
  });

  app.patch('/api/feed/posts/:postId', requireAuth, async (req, res) => {
    const result = await editSharedSocialPost({
      postId: String(req.params.postId || ''),
      actorId: req.authUser!.id,
      isAdmin: req.authUser!.role === 'ADMIN',
      caption: typeof req.body?.caption === 'string' ? req.body.caption : undefined,
      episodeTitle:
        req.body?.episodeTitle === null
          ? null
          : typeof req.body?.episodeTitle === 'string'
            ? req.body.episodeTitle
            : undefined,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    broadcastFeedSse('POST_UPDATED', result.post);
    await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: [
        {
          category: 'REACT',
          eventType: 'REACT_POST_EDITED',
          label: 'Modification d’une publication React.',
          screenName: 'React.',
          targetId: result.post.id,
          targetLabel:
            (typeof result.post.target?.title === 'string' ? result.post.target.title : null) ||
            result.post.caption?.slice(0, 80) ||
            result.post.id,
        },
      ],
    });
    res.status(200).json({ status: 'ok', post: result.post });
  });

  app.delete('/api/feed/posts/:postId', requireAuth, async (req, res) => {
    const result = await deleteSharedSocialPost({
      postId: String(req.params.postId || ''),
      actorId: req.authUser!.id,
      isAdmin: req.authUser!.role === 'ADMIN',
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok', deleted: true });
  });

  // --- Gestion complète des Séries Réact & Préférences BDD ---
  app.get('/api/feed/series/state', requireAuth, async (req, res) => {
    const prefs = await getUserSeriesPreferences(req.authUser!.id);
    res.status(200).json({ status: 'ok', ...prefs });
  });

  app.post('/api/feed/series/:seriesId/follow', requireAuth, async (req, res) => {
    const seriesId = String(req.params.seriesId || '').trim();
    if (!seriesId) {
      res.status(400).json({ status: 'error', message: 'Identifiant de série requis.' });
      return;
    }
    const result = await toggleUserSeriesFollowInDb(req.authUser!.id, seriesId);
    res.status(200).json({ status: 'ok', isFollowed: result.isFollowed, ...result.prefs });
  });

  app.post('/api/feed/series/watched', requireAuth, async (req, res) => {
    const postId = String(req.body?.postId || '').trim();
    if (!postId) {
      res.status(400).json({ status: 'error', message: 'Identifiant d’épisode requis.' });
      return;
    }
    const prefs = await markUserSeriesEpisodeWatchedInDb(req.authUser!.id, postId);
    res.status(200).json({ status: 'ok', ...prefs });
  });

  app.patch('/api/feed/series/:seriesId', requireAuth, async (req, res) => {
    const result = await updateSharedSeriesMetadata({
      seriesId: String(req.params.seriesId || ''),
      actorId: req.authUser!.id,
      isAdmin: req.authUser!.role === 'ADMIN',
      seriesTitle: typeof req.body?.seriesTitle === 'string' ? req.body.seriesTitle : undefined,
      plannedTotalEpisodes:
        req.body?.plannedTotalEpisodes === null
          ? null
          : typeof req.body?.plannedTotalEpisodes === 'number'
            ? req.body.plannedTotalEpisodes
            : undefined,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok', updatedCount: result.updatedCount });
  });

  app.delete('/api/feed/series/:seriesId', requireAuth, async (req, res) => {
    const result = await deleteSharedSeries({
      seriesId: String(req.params.seriesId || ''),
      actorId: req.authUser!.id,
      isAdmin: req.authUser!.role === 'ADMIN',
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok', deletedCount: result.deletedCount });
  });

  app.get('/api/feed/reports/mine', requireAuth, async (req, res) => {
    const [postReports, allCommentReports] = await Promise.all([
      listUserSubmittedPostReports(req.authUser!.id),
      hydrateSocialCommentReportsFromDb(),
    ]);
    const commentReports = allCommentReports.filter(
      (r) => r.reporterUserId === req.authUser!.id
    );
    res.status(200).json({ status: 'ok', postReports, commentReports });
  });

  app.post('/api/feed/posts/:postId/report', requireAuth, async (req, res) => {
    const report = await reportSharedSocialPost({
      postId: String(req.params.postId || ''),
      reporterUserId: req.authUser!.id,
      reporterName: req.authUser!.displayName,
      reasonId: typeof req.body?.reasonId === 'string' ? req.body.reasonId : 'OTHER',
      reporterExplanation:
        typeof req.body?.reporterExplanation === 'string' ? req.body.reporterExplanation : null,
      reportScope: req.body?.reportScope === 'SERIES' ? 'SERIES' : 'POST',
      seriesId: typeof req.body?.seriesId === 'string' ? req.body.seriesId : null,
    });
    await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: [
        {
          category: 'SECURITY',
          eventType: 'CONTENT_REPORTED',
          label: `Signalement envoyé (${typeof req.body?.reasonId === 'string' ? req.body.reasonId : 'OTHER'})`,
          screenName: 'React.',
          targetId: String(req.params.postId || ''),
          targetLabel: report.id,
        },
      ],
    });
    res.status(201).json({ status: 'ok', report });
  });

  app.get('/api/admin/feed/posts', requireAuth, requireAdmin, async (_req, res) => {
    const posts = await listAllSocialPostsForAdmin(150);
    res.status(200).json({ status: 'ok', posts });
  });

  app.patch('/api/admin/feed/posts/:postId/visibility', requireAuth, requireAdmin, async (req, res) => {
    const hidden = Boolean(req.body?.hidden);
    const ok = await togglePostModerationVisibilityByAdmin(String(req.params.postId || ''), hidden);
    if (!ok) {
      res.status(404).json({ status: 'error', message: 'Publication introuvable.' });
      return;
    }
    recordModerationDecision({
      actorName: req.authUser?.displayName || 'Admin DROP',
      automated: false,
      targetType: 'FEED_POST',
      targetId: String(req.params.postId || ''),
      action: hidden ? 'HIDDEN_BY_ADMIN' : 'RESTORED_BY_ADMIN',
      summary: hidden
        ? 'Publication masquée manuellement depuis la console Publications & Séries'
        : 'Publication rétablie manuellement depuis la console Publications & Séries',
    });
    res.status(200).json({ status: 'ok', hidden });
  });

  app.get('/api/admin/feed/reports', requireAuth, requireAdmin, async (_req, res) => {
    const reports = await listSocialPostReportsForAdmin();
    res.status(200).json({ status: 'ok', reports });
  });

  app.patch('/api/admin/feed/reports/:reportId', requireAuth, requireAdmin, async (req, res) => {
    const rawDec = String(req.body?.decision || '');
    const decision: Exclude<SocialPostReportStatus, 'OPEN'> =
      rawDec === 'POST_REMOVED' ||
      rawDec === 'APPROVED_RESTORED' ||
      rawDec === 'KEEP_CENSORED'
        ? rawDec
        : 'DISMISSED';
    const suspendAuthor = Boolean(req.body?.suspendAuthor);
    const reviewerName = req.authUser?.displayName || 'Admin DROP';
    const result = await resolveSocialPostReportByAdmin({
      reportId: String(req.params.reportId || ''),
      decision,
      adminNote: typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined,
      reviewerName,
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }

    let autoSuspended = false;
    let authorStrikes = 0;
    const authorId = result.report.postSnapshot?.authorId;
    if (decision === 'POST_REMOVED' && authorId && authorId !== SUPER_ADMIN_GOD_USER_ID) {
      const strikeRes = incrementAuthorStrike(authorId);
      authorStrikes = strikeRes.strikes;
      if (suspendAuthor || strikeRes.shouldAutoSuspend) {
        adminSuspendUser(authorId);
        autoSuspended = true;
        recordModerationDecision({
          actorName: suspendAuthor ? reviewerName : 'Auto-Modération DROP',
          automated: !suspendAuthor,
          targetType: 'USER_ACCOUNT',
          targetId: authorId,
          action: 'ACCOUNT_SUSPENDED',
          summary: `Compte ${result.report.postSnapshot?.authorName || authorId} suspendu (${strikeRes.strikes} strike(s))`,
        });
      }
    }

    res.status(200).json({
      status: 'ok',
      report: result.report,
      authorStrikes,
      autoSuspended,
    });
  });

  app.post('/api/admin/feed/reports/bulk', requireAuth, requireAdmin, async (req, res) => {
    const reportIds: string[] = Array.isArray(req.body?.reportIds)
      ? req.body.reportIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    if (reportIds.length === 0) {
      res.status(400).json({ status: 'error', message: 'Aucun signalement sélectionné.' });
      return;
    }
    const rawDec = String(req.body?.decision || '');
    const decision: Exclude<SocialPostReportStatus, 'OPEN'> =
      rawDec === 'POST_REMOVED' ||
      rawDec === 'APPROVED_RESTORED' ||
      rawDec === 'KEEP_CENSORED'
        ? rawDec
        : 'DISMISSED';
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined;
    const reviewerName = req.authUser?.displayName || 'Admin DROP';

    let processed = 0;
    for (const rid of reportIds.slice(0, 100)) {
      const r = await resolveSocialPostReportByAdmin({
        reportId: rid,
        decision,
        adminNote,
        reviewerName,
      });
      if (r.ok) {
        processed += 1;
        if (
          decision === 'POST_REMOVED' &&
          r.report.postSnapshot?.authorId &&
          r.report.postSnapshot.authorId !== SUPER_ADMIN_GOD_USER_ID
        ) {
          const strikeRes = incrementAuthorStrike(r.report.postSnapshot.authorId);
          if (strikeRes.shouldAutoSuspend) {
            adminSuspendUser(r.report.postSnapshot.authorId);
          }
        }
      }
    }
    res.status(200).json({ status: 'ok', processed, decision });
  });

  // --- Signalement & Modération des Commentaires du Fil ---
  app.post('/api/feed/posts/:postId/comments/:commentId/report', requireAuth, async (req, res) => {
    const postId = String(req.params.postId || '');
    const commentId = String(req.params.commentId || '');
    const post = getSocialPostByIdForAdmin(postId);
    const comment = post?.comments.find((c) => c.id === commentId);
    const targetObj = post?.target && typeof post.target === 'object' ? post.target : {};
    const { report, distinctReporters, shouldAutoRemove } = createSocialCommentReport({
      postId,
      commentId,
      commentAuthorId: comment?.authorId || String(req.body?.commentAuthorId || 'unknown'),
      commentAuthorName: comment?.authorName || String(req.body?.commentAuthorName || 'Auditeur'),
      commentBody:
        comment?.body ||
        String(req.body?.commentBody || '') ||
        (comment?.voiceNoteUrl || req.body?.voiceNoteUrl ? '[Note vocale]' : ''),
      voiceNoteUrl:
        comment?.voiceNoteUrl ||
        sanitizeVoiceNoteAudioUrl(req.body?.voiceNoteUrl) ||
        null,
      voiceDurationSec:
        comment?.voiceDurationSec ??
        (typeof req.body?.voiceDurationSec === 'number' ? req.body.voiceDurationSec : null),
      postTitle: String(targetObj.title || req.body?.postTitle || 'Fil DROP'),
      reporterUserId: req.authUser!.id,
      reporterName: req.authUser!.displayName,
      reasonId: typeof req.body?.reasonId === 'string' ? req.body.reasonId : 'OTHER',
      reporterExplanation:
        typeof req.body?.reporterExplanation === 'string' ? req.body.reporterExplanation : null,
    });

    if (shouldAutoRemove) {
      await removeSocialCommentByAdmin(postId, commentId);
      recordModerationDecision({
        actorName: 'Auto-Modération DROP',
        automated: true,
        targetType: 'FEED_COMMENT',
        targetId: commentId,
        action: 'AUTO_REMOVED',
        summary: `Commentaire retiré automatiquement (${distinctReporters} signalement(s) distinct(s))`,
      });
    }

    res.status(201).json({ status: 'ok', report, autoRemoved: shouldAutoRemove });
  });

  app.get('/api/admin/feed/comment-reports', requireAuth, requireAdmin, async (_req, res) => {
    const reports = await hydrateSocialCommentReportsFromDb();
    res.status(200).json({ status: 'ok', reports });
  });

  app.patch('/api/admin/feed/comment-reports/:reportId', requireAuth, requireAdmin, async (req, res) => {
    const rawDec = String(req.body?.decision || '');
    const decision: 'DISMISSED' | 'COMMENT_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED' =
      rawDec === 'COMMENT_REMOVED' ||
      rawDec === 'APPROVED_RESTORED' ||
      rawDec === 'KEEP_CENSORED'
        ? rawDec
        : 'DISMISSED';
    const reviewerName = req.authUser?.displayName || 'Admin DROP';
    const result = resolveSocialCommentReportRecord({
      reportId: String(req.params.reportId || ''),
      decision,
      adminNote: typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined,
      reviewerName,
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }
    if (decision === 'COMMENT_REMOVED') {
      await removeSocialCommentByAdmin(result.report.postId, result.report.commentId);
      if (
        result.report.commentAuthorId &&
        result.report.commentAuthorId !== 'unknown' &&
        result.report.commentAuthorId !== SUPER_ADMIN_GOD_USER_ID
      ) {
        const strikeRes = incrementAuthorStrike(result.report.commentAuthorId);
        if (strikeRes.shouldAutoSuspend) {
          adminSuspendUser(result.report.commentAuthorId);
        }
      }
    } else if (decision === 'APPROVED_RESTORED' || decision === 'KEEP_CENSORED') {
      await updateSocialCommentCensorByAdmin(
        result.report.postId,
        result.report.commentId,
        decision
      );
    }
    res.status(200).json({ status: 'ok', report: result.report });
  });

  app.post('/api/admin/feed/comment-reports/bulk', requireAuth, requireAdmin, async (req, res) => {
    const reportIds: string[] = Array.isArray(req.body?.reportIds)
      ? req.body.reportIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    const rawDec = String(req.body?.decision || '');
    const decision: 'DISMISSED' | 'COMMENT_REMOVED' | 'APPROVED_RESTORED' | 'KEEP_CENSORED' =
      rawDec === 'COMMENT_REMOVED' ||
      rawDec === 'APPROVED_RESTORED' ||
      rawDec === 'KEEP_CENSORED'
        ? rawDec
        : 'DISMISSED';
    const reviewerName = req.authUser?.displayName || 'Admin DROP';
    let processed = 0;
    for (const rid of reportIds.slice(0, 100)) {
      const r = resolveSocialCommentReportRecord({ reportId: rid, decision, reviewerName });
      if (r.ok) {
        processed += 1;
        if (decision === 'COMMENT_REMOVED') {
          await removeSocialCommentByAdmin(r.report.postId, r.report.commentId);
        } else if (decision === 'APPROVED_RESTORED' || decision === 'KEEP_CENSORED') {
          await updateSocialCommentCensorByAdmin(r.report.postId, r.report.commentId, decision);
        }
      }
    }
    res.status(200).json({ status: 'ok', processed, decision });
  });

  // --- Moteur d'Automatismes, Journal Décisions & Agrégateur Pastilles Temps Réel Admin ---
  app.get('/api/admin/moderation/rules', requireAuth, requireAdmin, (_req, res) => {
    res.status(200).json({ status: 'ok', rules: getModerationRules() });
  });

  app.put('/api/admin/moderation/rules', requireAuth, requireAdmin, (req, res) => {
    const updated = updateModerationRules(
      {
        autoHideReportThreshold:
          typeof req.body?.autoHideReportThreshold === 'number'
            ? req.body.autoHideReportThreshold
            : undefined,
        autoSuspendStrikesThreshold:
          typeof req.body?.autoSuspendStrikesThreshold === 'number'
            ? req.body.autoSuspendStrikesThreshold
            : undefined,
        blockedKeywords: Array.isArray(req.body?.blockedKeywords)
          ? req.body.blockedKeywords
          : undefined,
        blockExternalLinks:
          typeof req.body?.blockExternalLinks === 'boolean'
            ? req.body.blockExternalLinks
            : undefined,
        zeroToleranceMode:
          typeof req.body?.zeroToleranceMode === 'boolean'
            ? req.body.zeroToleranceMode
            : undefined,
      },
      req.authUser?.displayName || 'Admin DROP'
    );
    res.status(200).json({ status: 'ok', rules: updated });
  });

  app.get('/api/admin/moderation/decisions', requireAuth, requireAdmin, (req, res) => {
    const limit = Number(req.query.limit) || 60;
    res.status(200).json({ status: 'ok', decisions: listModerationDecisions(limit) });
  });

  app.get('/api/admin/blue-badge/requests', requireAuth, requireAdmin, async (_req, res) => {
    const pending = await listPendingBlueBadgeRequests();
    const allUsers = await listAllPlatformUsersForAdmin();
    const enriched = pending.map((reqItem) => {
      const u = allUsers.find((usr) => usr.id === reqItem.userId);
      return {
        userId: reqItem.userId,
        requestedAtIso: reqItem.requestedAtIso,
        displayName: u?.displayName || 'Auditeur DROP',
        email: u?.email || '',
        username: u?.username || null,
        role: u?.role || 'LISTENER',
      };
    });
    res.status(200).json({ status: 'ok', requests: enriched });
  });

  app.get('/api/admin/inbox-counts', requireAuth, requireAdmin, async (_req, res) => {
    const safeList = async <T,>(fn: () => Promise<T[]>): Promise<T[]> => {
      try {
        return await fn();
      } catch {
        return [];
      }
    };

    const [
      feedReports,
      proReports,
      partnerSubmissions,
      partnerResets,
      partnerPortals,
      pendingBlueBadges,
    ] = await Promise.all([
      safeList(() => listSocialPostReportsForAdmin()),
      safeList(() => listProAbuseReportsForAdmin()),
      safeList(() => listPartnerSubmissions()),
      safeList(() => listPartnerPasswordResetRequests()),
      safeList(() => listAllPartnerPortalsForAdmin()),
      safeList(() => listPendingBlueBadgeRequests()),
    ]);

    const openFeedReports = feedReports.filter((r) => r.status === 'OPEN').length;
    const openCommentReports = listSocialCommentReportsForAdmin().filter(
      (r) => r.status === 'OPEN'
    ).length;
    const openProReports = proReports.filter(
      (r) => r.status === 'OPEN' || r.status === 'UNDER_REVIEW'
    ).length;

    const pendingSubmissions = partnerSubmissions.filter(
      (s) => s.status === 'PENDING_REVIEW' || s.status === 'IN_REVIEW'
    ).length;
    const pendingPasswordResets = partnerResets.filter((r) => r.status === 'PENDING').length;
    const suspendedPortals = partnerPortals.filter((p) => !p.isActive).length;

    // Alertes sécurité critiques récentes (< 24h)
    const since24h = Date.now() - 24 * 3_600_000;
    const recentCriticalSecurity = getRecentSecurityAuditLogs(100).filter(
      (ev) => (ev.outcome === 'DENY' || ev.outcome === 'ERROR') && Date.parse(ev.timestampIso) >= since24h
    ).length;

    const moderationCount = openFeedReports + openCommentReports + openProReports;
    const partnersCount = pendingSubmissions + pendingPasswordResets;
    const listenersCount = pendingBlueBadges.length;
    const securityCount = suspendedPortals + recentCriticalSecurity;
    const totalPending = moderationCount + partnersCount + listenersCount + securityCount;

    res.status(200).json({
      status: 'ok',
      computedAtIso: new Date().toISOString(),
      totalPending,
      bySpace: {
        '00_OVERVIEW': totalPending,
        '01_MODERATION': moderationCount,
        '01_CATALOGUE': 0,
        '02_STUDIO': pendingSubmissions,
        '03_LISTENERS': listenersCount,
        '04_PARTNERS': partnersCount,
        '05_FINANCE': 0,
        '06_ADS': 0,
        '07_INFRASTRUCTURE': 0,
        '08_SECURITY': securityCount,
      },
      breakdown: {
        openFeedReports,
        openCommentReports,
        openProReports,
        pendingSubmissions,
        pendingPasswordResets,
        pendingBlueBadges: listenersCount,
        suspendedPortals,
        recentCriticalSecurity,
      },
    });
  });

  app.get('/api/feed/statuses', async (_req, res) => {
    const statuses = await listActiveSharedStatuses();
    res.status(200).json({ status: 'ok', statuses });
  });

  app.post('/api/feed/statuses', requireAuth, async (req, res) => {
    const rawStatus =
      req.body && typeof req.body.status === 'object' && req.body.status !== null
        ? (req.body.status as Record<string, unknown>)
        : (req.body as Record<string, unknown>);
    const created = await createSharedStatus({
      rawStatus,
      authUser: {
        id: req.authUser!.id,
        displayName: req.authUser!.displayName,
        username: req.authUser!.username,
      },
    });
    broadcastFeedSse('STATUS_CREATED', created);
    const statusTrackTitle =
      typeof created.target?.title === 'string'
        ? created.target.title
        : typeof created.target?.trackTitle === 'string'
          ? created.target.trackTitle
          : null;
    await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: [
        {
          category: 'REACT',
          eventType: 'STATUS_PUBLISHED',
          label: statusTrackTitle
            ? `Statut 4h publié sur « ${statusTrackTitle} »`
            : 'Statut 4h publié',
          screenName: 'React.',
          targetId: created.id,
          targetLabel: statusTrackTitle || 'Statut 4h',
        },
      ],
    });
    res.status(201).json({ status: 'ok', statusItem: created });
  });

  app.post('/api/feed/statuses/:statusId/react', requireAuth, async (req, res) => {
    const action = String(req.body?.action || '').toUpperCase();
    if (!['SEEN', 'LIKE', 'DISLIKE', 'REDROP'].includes(action)) {
      res.status(400).json({ status: 'error', message: 'Action statut invalide.' });
      return;
    }
    const result = await reactToSharedStatus({
      statusId: String(req.params.statusId || ''),
      actorId: req.authUser!.id,
      action: action as 'SEEN' | 'LIKE' | 'DISLIKE' | 'REDROP',
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok', statusItem: result.status });
  });

  app.delete('/api/feed/statuses/:statusId', requireAuth, async (req, res) => {
    const result = await deleteSharedStatus({
      statusId: String(req.params.statusId || ''),
      actorId: req.authUser!.id,
      isAdmin: req.authUser!.role === 'ADMIN',
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok', deleted: true });
  });

  // Signed Upload URL directe vers Supabase Storage status_videos (contourne la limite 4,5 Mo Vercel)
  app.post('/api/feed/signed-video-upload', requireAuth, async (req, res) => {
    const key = String(req.body?.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const mimeType = String(req.body?.mimeType || 'video/webm').toLowerCase();
    if (!key) {
      res.status(400).json({ status: 'error', message: 'Clé vidéo requise.' });
      return;
    }
    if (mimeType !== 'video/webm' && mimeType !== 'video/mp4') {
      res.status(400).json({ status: 'error', message: 'Format vidéo autorisé : WebM ou MP4.' });
      return;
    }
    const ext = mimeType === 'video/mp4' ? 'mp4' : 'webm';
    const storagePath = `${req.authUser!.id}/${key}.${ext}`;
    const sb = getServerSupabaseAdmin() ?? getServerSupabase();
    if (!sb) {
      res.status(503).json({ status: 'error', message: 'Stockage cloud indisponible.' });
      return;
    }
    const { data, error } = await sb.storage
      .from('status_videos')
      .createSignedUploadUrl(storagePath);
    if (error || !data) {
      res.status(500).json({ status: 'error', message: 'Impossible de signer l’upload vidéo.' });
      return;
    }
    res.status(200).json({
      status: 'ok',
      bucket: 'status_videos',
      path: storagePath,
      signedUrl: data.signedUrl,
      token: data.token,
    });
  });

  app.post('/api/feed/media-upload', requireAuth, async (req, res) => {
    const key = String(req.body?.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const base64 = typeof req.body?.base64 === 'string' ? req.body.base64 : '';
    const mimeType = String(req.body?.mimeType || 'video/webm').toLowerCase();
    if (!key || !base64) {
      res.status(400).json({ status: 'error', message: 'Clé et contenu vidéo requis.' });
      return;
    }
    if (mimeType !== 'video/webm' && mimeType !== 'video/mp4') {
      res.status(400).json({ status: 'error', message: 'Seuls WebM et MP4 sont autorisés.' });
      return;
    }
    const raw = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
    const buffer = Buffer.from(raw, 'base64');
    if (buffer.length === 0 || buffer.length > 4_000_000) {
      res.status(413).json({ status: 'error', message: 'Vidéo trop volumineuse pour l’envoi direct.' });
      return;
    }
    const ext = mimeType === 'video/mp4' ? 'mp4' : 'webm';
    const storagePath = `${req.authUser!.id}/${key}.${ext}`;
    const sb = getServerSupabaseAdmin() ?? getServerSupabase();
    if (sb && process.env.VITEST !== 'true') {
      const { error } = await sb.storage.from('status_videos').upload(storagePath, buffer, {
        contentType: mimeType,
        upsert: true,
      });
      if (!error) {
        res.status(201).json({ status: 'ok', key, storagePath });
        return;
      }
    }
    res.status(201).json({ status: 'ok', key, storagePath: null });
  });

  // Stockage & lecture universelle des notes vocales (Supabase Storage + Range 206 iOS Safari)
  const memoryVoiceNotes = new Map<string, { buffer: Buffer; mimeType: string }>();
  const voiceUploadMulter = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2_600_000, files: 1 },
  });

  app.post(
    '/api/feed/voice-notes/upload',
    requireAuth,
    uploadRateLimiter,
    voiceUploadMulter.single('file'),
    async (req, res) => {
      const ALLOWED_VOICE_MIMES: Record<string, string> = {
        'audio/wav': 'wav',
        'audio/x-wav': 'wav',
        'audio/mp4': 'mp4',
        'audio/x-m4a': 'mp4',
        'audio/mpeg': 'mp3',
        'audio/mp3': 'mp3',
        'audio/webm': 'webm',
        'audio/ogg': 'ogg',
        'audio/aac': 'mp4',
      };

      let buffer: Buffer | null = null;
      let rawMime = '';
      if (req.file?.buffer && req.file.buffer.length > 0) {
        buffer = req.file.buffer;
        rawMime = (req.file.mimetype || '').split(';')[0].trim().toLowerCase();
      } else if (typeof req.body?.base64 === 'string' && req.body.base64.trim()) {
        const b64 = req.body.base64.trim();
        const raw = b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
        buffer = Buffer.from(raw, 'base64');
        rawMime = String(req.body?.mimeType || 'audio/wav')
          .split(';')[0]
          .trim()
          .toLowerCase();
      }

      if (!buffer || buffer.length === 0) {
        res.status(400).json({ status: 'error', message: 'Fichier note vocale vide.' });
        return;
      }
      if (buffer.length > 2_500_000) {
        res.status(413).json({ status: 'error', message: 'Note vocale trop lourde (2,5 Mo max).' });
        return;
      }

      const ext = ALLOWED_VOICE_MIMES[rawMime];
      if (!ext) {
        res.status(400).json({ status: 'error', message: 'Format audio de note vocale non autorisé.' });
        return;
      }

      const key = `vn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      const storagePath = `voice-notes/${key}.${ext}`;
      const sb = getServerSupabaseAdmin() ?? getServerSupabase();

      if (sb && process.env.VITEST !== 'true') {
        try {
          const { error } = await sb.storage.from('status_videos').upload(storagePath, buffer, {
            contentType: rawMime,
            upsert: true,
          });
          if (!error) {
            res.status(201).json({
              status: 'ok',
              key,
              mimeType: rawMime,
              url: `/api/feed/voice-notes/${encodeURIComponent(key)}`,
            });
            return;
          }
        } catch {
          // Fallback mémoire si Storage indisponible en dev
        }
      }

      memoryVoiceNotes.set(key, { buffer, mimeType: rawMime });
      if (memoryVoiceNotes.size > 120) {
        const oldestKey = memoryVoiceNotes.keys().next().value;
        if (oldestKey) memoryVoiceNotes.delete(oldestKey);
      }

      res.status(201).json({
        status: 'ok',
        key,
        mimeType: rawMime,
        url: `/api/feed/voice-notes/${encodeURIComponent(key)}`,
      });
    }
  );

  app.get('/api/feed/voice-notes/:key', async (req, res) => {
    const key = String(req.params.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 72);
    if (!key) {
      res.status(400).json({ status: 'error', message: 'Clé audio invalide.' });
      return;
    }

    const sb = getServerSupabaseAdmin() ?? getServerSupabase();
    if (sb && process.env.VITEST !== 'true') {
      for (const ext of ['wav', 'mp4', 'mp3', 'webm', 'ogg']) {
        try {
          const { data } = await sb.storage
            .from('status_videos')
            .createSignedUrl(`voice-notes/${key}.${ext}`, 300);
          if (data?.signedUrl) {
            res.setHeader('Cache-Control', 'public, max-age=180');
            res.redirect(302, data.signedUrl);
            return;
          }
        } catch {
          // Essayer l'extension suivante
        }
      }
    }

    const mem = memoryVoiceNotes.get(key);
    if (!mem) {
      res.status(404).json({ status: 'error', message: 'Note vocale introuvable.' });
      return;
    }

    const total = mem.buffer.length;
    res.setHeader('Content-Type', mem.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=300');

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const parsed = parseHttpByteRange(rangeHeader, total);
      if (parsed.valid) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${total}`);
        res.setHeader('Content-Length', String(parsed.end - parsed.start + 1));
        res.end(mem.buffer.subarray(parsed.start, parsed.end + 1));
        return;
      }
      res.status(416);
      res.setHeader('Content-Range', parsed.contentRange);
      res.end();
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(total));
    res.end(mem.buffer);
  });

  app.get('/api/feed/media/:key', optionalAuth, async (req, res) => {
    const key = String(req.params.key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const sb = getServerSupabaseAdmin() ?? getServerSupabase();
    if (!key || !sb) {
      res.status(404).json({ status: 'error', message: 'Vidéo introuvable.' });
      return;
    }
    // Recherche la vidéo dans status_videos (dossier auteur issu du post/statut ou utilisateur courant)
    const posts = await listSharedSocialPosts(100);
    const statuses = await listActiveSharedStatuses();
    const ownerId =
      posts.find((p) => p.videoIdbKey === key)?.authorId ||
      statuses.find((s) => s.videoIdbKey === key)?.userId ||
      req.authUser?.id ||
      '';
    if (!ownerId) {
      res.status(404).json({ status: 'error', message: 'Vidéo expirée ou introuvable.' });
      return;
    }
    for (const ext of ['mp4', 'webm']) {
      const { data } = await sb.storage
        .from('status_videos')
        .createSignedUrl(`${ownerId}/${key}.${ext}`, 180);
      if (data?.signedUrl) {
        res.redirect(302, data.signedUrl);
        return;
      }
    }
    res.status(404).json({ status: 'error', message: 'Vidéo expirée ou introuvable.' });
  });

  app.get('/api/live-events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    // En environnement Serverless (Vercel), ne pas bloquer la fonction jusqu'au timeout 300s
    if (process.env.VERCEL) {
      res.write(`retry: 30000\ndata: ${JSON.stringify({ type: 'CONNECTED', version: catalogVersion })}\n\n`);
      res.end();
      return;
    }

    sseClients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', version: catalogVersion })}\n\n`);

    const ping = setInterval(() => {
      try {
        res.write(`data: ${JSON.stringify({ type: 'PING', timestamp: Date.now() })}\n\n`);
      } catch {
        clearInterval(ping);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(ping);
      sseClients.delete(res);
    });
  });

  // --------------------------------------------------------------------------
  // 4. MÉDIAS SÉCURISÉS (MULTIPART + MAGIC BYTES + CONFINEMENT + RANGE RFC 9110)
  // --------------------------------------------------------------------------
  const uploadMulter = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  });

  app.post(
    '/api/media/upload',
    requireAuth,
    uploadRateLimiter,
    uploadMulter.single('file'),
    async (req, res) => {
      const kindParam = String(req.body?.kind || 'cover') as AllowedMediaKind;
      if (kindParam !== 'audio' && kindParam !== 'cover' && kindParam !== 'video') {
        res.status(400).json({ status: 'error', message: 'Type média invalide (audio|cover|video).' });
        return;
      }
      // Audio et pochettes catalogue réservés ADMIN ; vidéos courtes autorisées aux auditeurs authentifiés
      if ((kindParam === 'audio' || kindParam === 'cover') && req.authUser!.role !== 'ADMIN') {
        recordSecurityAudit({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'MEDIA_UPLOAD_FORBIDDEN',
          ip: req.ip,
          outcome: 'DENY',
        });
        res.status(403).json({ status: 'error', message: 'Upload réservé aux administrateurs.' });
        return;
      }

      if (!req.file?.buffer) {
        res.status(400).json({ status: 'error', message: 'Fichier binaire multipart requis.' });
        return;
      }

      const verified = detectVerifiedMediaSignature(req.file.buffer, kindParam);
      if (!verified) {
        recordSecurityAudit({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'MEDIA_MAGIC_BYTES_REJECTED',
          ip: req.ip,
          outcome: 'DENY',
          metadata: { declaredMime: req.file.mimetype, kind: kindParam },
        });
        res.status(400).json({
          status: 'error',
          code: 'UNSUPPORTED_OR_MALICIOUS_FILE',
          message: 'Signature binaire non reconnue ou format interdit (SVG/HTML/JS refusés).',
        });
        return;
      }

      const safeTarget = resolveSafeMediaPath(env.storageRoot, verified.safeFilename);
      if (!safeTarget.valid) {
        res.status(400).json({ status: 'error', message: safeTarget.error });
        return;
      }

      await fsPromises.writeFile(safeTarget.filePath, req.file.buffer, { flag: 'wx' });

      res.status(201).json({
        status: 'ok',
        mediaId: verified.safeFilename,
        mimeType: verified.mimeType,
        url: `/api/media/${verified.safeFilename}`,
      });
    }
  );

  app.get('/api/media/:mediaId', optionalAuth, (req, res) => {
    const resolved = resolveSafeMediaPath(env.storageRoot, String(req.params.mediaId || ''));
    if (!resolved.valid) {
      recordSecurityAudit({
        action: 'MEDIA_PATH_TRAVERSAL_BLOCKED',
        targetResource: String(req.params.mediaId || '').slice(0, 120),
        ip: req.ip,
        outcome: 'DENY',
      });
      res.status(400).json({ status: 'error', message: resolved.error });
      return;
    }

    if (!fs.existsSync(resolved.filePath)) {
      res.status(404).json({ status: 'error', message: 'Média introuvable.' });
      return;
    }

    const stat = fs.statSync(resolved.filePath);
    const fileSize = stat.size;
    const isAudioMedia = resolved.mimeType.startsWith('audio/');
    if (isAudioMedia) {
      const requestedQuality = String(req.query.quality || 'OPUS_128').toUpperCase();
      const userPlanId = req.authUser
        ? getUserEffectivePlanId(req.authUser.id, Date.now(), req.authUser.role)
        : 'FREE';
      const isPremiumOrAdmin = req.authUser?.role === 'ADMIN' || userPlanId !== 'FREE';
      const allowedQuality =
        requestedQuality === 'FLAC_LOSSLESS' || requestedQuality === 'OPUS_192'
          ? isPremiumOrAdmin
            ? requestedQuality
            : 'OPUS_128'
          : requestedQuality === 'OPUS_64'
            ? 'OPUS_64'
            : 'OPUS_128';
      const bitrateMap: Record<string, string> = {
        FLAC_LOSSLESS: '900',
        OPUS_192: '192',
        OPUS_128: '128',
        OPUS_64: '64',
      };
      res.setHeader('X-Drop-Audio-Quality', allowedQuality);
      res.setHeader('X-Drop-Target-Bitrate-Kbps', bitrateMap[allowedQuality] || '128');
      if (allowedQuality !== requestedQuality && (requestedQuality === 'FLAC_LOSSLESS' || requestedQuality === 'OPUS_192')) {
        res.setHeader('X-Drop-Quality-Clamped', 'PREMIUM_REQUIRED');
      }
    }
    res.setHeader(
      'Cache-Control',
      isAudioMedia ? 'private, no-store, max-age=0' : 'public, max-age=31536000, immutable'
    );
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const parsedRange = parseHttpByteRange(rangeHeader, fileSize);
      if (!parsedRange.valid) {
        res.setHeader('Content-Range', parsedRange.contentRange);
        res.status(416).end();
        return;
      }
      const { start, end } = parsedRange;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': end - start + 1,
        'Content-Type': resolved.mimeType,
      });
      const stream = fs.createReadStream(resolved.filePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      res.on('close', () => stream.destroy());
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': resolved.mimeType,
    });
    const stream = fs.createReadStream(resolved.filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });

  // --------------------------------------------------------------------------
  // 5. PROOF-OF-LISTEN & SYNC HORS-LIGNE (AUTHENTIFIÉ + ANTI-FARM)
  // --------------------------------------------------------------------------
  app.post(
    '/api/playback/sessions',
    requireAuth,
    validateBody(playbackSessionCreateSchema),
    async (req, res) => {
      const userId = req.authUser!.id;
      const planId = getUserEffectivePlanId(userId, Date.now(), req.authUser!.role);
      const session = issuePlaybackSession({
        userId,
        trackId: req.body.trackId,
        trackDurationSec: req.body.trackDurationSec,
        planId,
        campaignId: req.body.campaignId,
      });
      await flushPlaybackSessionPersistence(session.sessionId);
      const startedTrack = catalogCache
        .flatMap((alb) => alb.tracks)
        .find((t) => t.id === req.body.trackId);
      await recordUserActivityEvents({
        userId,
        userEmail: req.authUser!.email ?? null,
        userName: req.authUser!.displayName ?? null,
        events: [
          {
            category: 'AUDIO',
            eventType: 'TRACK_PLAY_START',
            label: startedTrack
              ? `Écoute lancée : « ${startedTrack.title} » — ${startedTrack.artist}`
              : `Écoute lancée (titre ${req.body.trackId})`,
            screenName: 'Lecteur',
            targetId: req.body.trackId,
            targetLabel: startedTrack
              ? `${startedTrack.title} — ${startedTrack.artist}`
              : req.body.trackId,
            metadata: {
              trackTitle: startedTrack?.title || req.body.trackId,
              artistName: startedTrack?.artist || 'Artiste DROP',
              album: startedTrack?.album || 'Single',
              streamCategory: session.streamCategory,
            },
          },
        ],
      });
      res.status(201).json({
        status: 'ok',
        sessionId: session.sessionId,
        sessionToken: session.sessionToken,
        streamCategory: session.streamCategory,
        issuedAtIso: new Date(session.issuedAtMs).toISOString(),
      });
    }
  );

  app.post(
    '/api/playback/sessions/:sessionId/heartbeat',
    requireAuth,
    validateBody(playbackHeartbeatSchema),
    async (req, res) => {
      const sessionId = String(req.params.sessionId);
      await ensurePlaybackSessionHydrated(sessionId);
      const result = recordSessionHeartbeat({
        sessionId,
        sessionToken: req.body.sessionToken,
        userId: req.authUser!.id,
      });
      if (!result.ok) {
        res.status(403).json({ status: 'error', message: result.error });
        return;
      }
      await flushPlaybackSessionPersistence(sessionId);
      res.status(200).json({ status: 'ok', heartbeatCount: result.heartbeatCount });
    }
  );

  app.post(
    '/api/playback/sessions/:sessionId/validate',
    requireAuth,
    validateBody(playbackValidateSchema),
    async (req, res) => {
      const sessionId = String(req.params.sessionId);
      await ensurePlaybackSessionHydrated(sessionId);
      const result = validatePlaybackSession({
        sessionId,
        sessionToken: req.body.sessionToken,
        userId: req.authUser!.id,
        reportedSeconds: req.body.reportedSeconds,
        volumePct: req.body.volumePct,
        isHumanInteraction: req.body.isHumanInteraction,
      });
      if (!result.valid) {
        recordSecurityAudit({
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'ECG_VALIDATION_REJECTED',
          targetResource: sessionId,
          ip: req.ip,
          outcome: 'DENY',
          metadata: { reason: result.rejectionReason },
        });
        res.status(400).json({ status: 'error', ...result });
        return;
      }
      await flushPlaybackSessionPersistence(sessionId);
      const validatedTrack = result.trackId
        ? catalogCache.flatMap((alb) => alb.tracks).find((t) => t.id === result.trackId)
        : undefined;
      await recordUserActivityEvents({
        userId: req.authUser!.id,
        userEmail: req.authUser!.email ?? null,
        userName: req.authUser!.displayName ?? null,
        events: [
          {
            category: 'AUDIO',
            eventType: 'TRACK_STREAM_VALIDATED',
            label: validatedTrack
              ? `Écoute validée (${Math.round(req.body.reportedSeconds)}s) : « ${validatedTrack.title} » — ${validatedTrack.artist}`
              : `Écoute validée (${Math.round(req.body.reportedSeconds)}s)`,
            screenName: 'Lecteur',
            targetId: result.trackId || sessionId,
            targetLabel: validatedTrack
              ? `${validatedTrack.title} — ${validatedTrack.artist}`
              : result.trackId || sessionId,
            metadata: {
              trackTitle: validatedTrack?.title || result.trackId || 'Titre',
              artistName: validatedTrack?.artist || 'Artiste DROP',
              listenedSeconds: Math.round(req.body.reportedSeconds),
            },
          },
        ],
      });
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/sync-metrics',
    requireAuth,
    validateBody(offlineSyncBatchSchema),
    async (req, res) => {
      const summary = await processAndPersistOfflineSyncBatch({
        userId: req.authUser!.id,
        events: req.body.events,
        getTrackDurationById: (tid) => {
          for (const alb of catalogCache) {
            const trk = alb.tracks.find((t) => t.id === tid);
            if (trk) return trk.duration;
          }
          return undefined;
        },
        onCreditTrackEngagement: (tid, delta) => {
          for (const alb of catalogCache) {
            const trk = alb.tracks.find((t) => t.id === tid);
            if (trk) {
              if (delta.realPlaysDelta !== 0) {
                trk.realPlays = Math.max(0, (trk.realPlays || 0) + delta.realPlaysDelta);
                trk.listenSessions = Math.max(0, (trk.listenSessions || 0) + delta.realPlaysDelta);
                if (delta.realPlaysDelta > 0) {
                  enqueueCriticalServerlessWrite(
                    'bugada.anon_stream_offline_sync',
                    recordAnonymizedStreamEvent({
                      trackId: trk.id,
                      artistName: trk.artist,
                      listenedSeconds: Math.max(30, delta.listenSecondsDelta || trk.duration || 180),
                      trackDurationSeconds: trk.duration || 180,
                      isSponsored: Boolean(trk.sponsoredCampaign),
                      isReplay: delta.loopsDelta > 0,
                    })
                  );
                }
              }
              if (delta.likesDelta !== 0) {
                trk.likesCount = Math.max(0, (trk.likesCount || 0) + delta.likesDelta);
              }
              if (delta.sharesDelta !== 0) {
                trk.recommendationsCount = Math.max(
                  0,
                  (trk.recommendationsCount || 0) + delta.sharesDelta
                );
              }
              if (delta.loopsDelta !== 0) {
                trk.loopPlaysCount = Math.max(0, (trk.loopPlaysCount || 0) + delta.loopsDelta);
              }
              if (delta.listenSecondsDelta !== 0) {
                trk.totalListenSeconds = Math.max(
                  0,
                  (trk.totalListenSeconds || 0) + delta.listenSecondsDelta
                );
              }
              if (delta.ecgPointsDelta !== 0) {
                trk.algoPoints = Math.max(
                  0,
                  Number(((trk.algoPoints || 0) + delta.ecgPointsDelta).toFixed(2))
                );
              }
              break;
            }
          }
        },
      });

      const syncActivityEvents: Array<{
        category: ActivityEventCategory;
        eventType: string;
        label: string;
        screenName: string;
        targetId: string;
        targetLabel: string;
        metadata: Record<string, unknown>;
      }> = [];
      for (const ev of req.body.events.slice(0, 20)) {
        const matchedTrack = catalogCache.flatMap((alb) => alb.tracks).find((t) => t.id === ev.trackId);
        const trackTitle = matchedTrack?.title || ev.trackId;
        const artistName = matchedTrack?.artist || 'Artiste DROP';
        const targetLabel = `${trackTitle} — ${artistName}`;
        if (ev.type === 'PLAY_VALIDATED' || ev.type === 'PLAY_COMPLETE' || ev.type === 'LOOP') {
          syncActivityEvents.push({
            category: 'AUDIO',
            eventType: ev.type === 'LOOP' ? 'TRACK_REPLAY' : 'TRACK_STREAM_VALIDATED',
            label: `Écoute ${ev.isOffline ? 'hors-ligne synchronisée' : 'validée'} : « ${trackTitle} » — ${artistName}`,
            screenName: 'Lecteur',
            targetId: ev.trackId,
            targetLabel,
            metadata: {
              trackTitle,
              artistName,
              listenedSeconds: Math.round(ev.listenSeconds || 30),
              offline: Boolean(ev.isOffline),
            },
          });
        } else if (ev.type === 'LIKE') {
          syncActivityEvents.push({
            category: 'AUDIO',
            eventType: 'TRACK_LIKED',
            label: `Titre aimé : « ${trackTitle} » — ${artistName}`,
            screenName: 'Lecteur',
            targetId: ev.trackId,
            targetLabel,
            metadata: { trackTitle, artistName },
          });
        } else if (ev.type === 'SHARE') {
          syncActivityEvents.push({
            category: 'AUDIO',
            eventType: 'TRACK_SHARED',
            label: `Titre partagé : « ${trackTitle} » — ${artistName}`,
            screenName: 'Lecteur',
            targetId: ev.trackId,
            targetLabel,
            metadata: { trackTitle, artistName },
          });
        }
      }
      if (syncActivityEvents.length > 0) {
        await recordUserActivityEvents({
          userId: req.authUser!.id,
          userEmail: req.authUser!.email ?? null,
          userName: req.authUser!.displayName ?? null,
          events: syncActivityEvents,
        });
      }

      res.status(200).json({
        status: 'ok',
        ...summary,
      });
    }
  );

  // --------------------------------------------------------------------------
  // 6. JETONS ACID, MISSIONS, ABONNEMENTS & PAIEMENTS MOBILE MONEY (ANTI-IDOR)
  // --------------------------------------------------------------------------
  app.get('/api/tokens/wallet', requireAuth, async (req, res) => {
    await ensureUserEconomyHydrated(req.authUser!.id);
    const userId = req.authUser!.id;
    res.status(200).json({
      status: 'ok',
      wallet: getOrCreateServerUserWallet(userId),
      history: getUserLedgerEntries(userId, 50),
      activeSubscription: getUserActiveSubscription(userId),
      subscriptions: getUserSubscriptionsList(userId),
    });
  });

  app.get('/api/campaigns', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      campaigns: listActiveCampaigns('ACTIVE'),
    });
  });

  const emptyStrictBodySchema = z.object({}).strict();

  app.get('/api/tokens/daily-claim/status', requireAuth, async (req, res) => {
    const status = await getServerDailyRewardStatus(req.authUser!.id);
    res.status(200).json({ status: 'ok', ...status });
  });

  app.post(
    '/api/tokens/daily-claim',
    requireAuth,
    financialRateLimiter,
    validateBody(emptyStrictBodySchema),
    async (req, res) => {
      const result = await claimServerDailyReward(req.authUser!.id);
      if (!result.success) {
        res.status(result.alreadyClaimed ? 409 : 400).json({ status: 'error', message: result.error });
        return;
      }
      await recordUserActivityEvents({
        userId: req.authUser!.id,
        userEmail: req.authUser!.email ?? null,
        userName: req.authUser!.displayName ?? null,
        events: [
          {
            category: 'ECONOMY',
            eventType: 'DAILY_REWARD_CLAIMED',
            label: `Voucher quotidien récupéré (+${result.rewardTokens} jetons, jour ${result.streakDay})`,
            screenName: 'Récompenses',
            metadata: { rewardTokens: result.rewardTokens, streakDay: result.streakDay },
          },
        ],
      });
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/tokens/missions/complete',
    requireAuth,
    financialRateLimiter,
    validateBody(missionCompleteSchema),
    async (req, res) => {
      const result = await completeServerSponsoredMission({
        userId: req.authUser!.id,
        campaignId: req.body.campaignId,
        playbackSessionId: req.body.playbackSessionId,
        opinionText: req.body.opinionText,
      });
      if (!result.success) {
        res.status(result.alreadyRewarded ? 409 : 400).json({
          status: 'error',
          alreadyRewarded: Boolean(result.alreadyRewarded),
          message: result.error,
        });
        return;
      }
      await recordUserActivityEvents({
        userId: req.authUser!.id,
        userEmail: req.authUser!.email ?? null,
        userName: req.authUser!.displayName ?? null,
        events: [
          {
            category: 'ECONOMY',
            eventType: 'SPONSORED_MISSION_COMPLETED',
            label: `Mission sponsorisée validée (+${result.rewardTokens} jetons)`,
            screenName: 'Missions',
            targetId: req.body.campaignId,
            metadata: { rewardTokens: result.rewardTokens },
          },
        ],
      });
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/subscriptions/redeem-tokens',
    requireAuth,
    financialRateLimiter,
    validateBody(redeemTokensPassSchema),
    async (req, res) => {
      const result = await redeemPassWithTokensAtomic({
        userId: req.authUser!.id,
        planId: req.body.planId,
        idempotencyKey: req.body.idempotencyKey,
        directAmountFcfa: req.body.directAmountFcfa,
      });
      if (!result.success) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/payments/initiate',
    requireAuth,
    financialRateLimiter,
    validateBody(initiatePaymentSchema),
    async (req, res) => {
      const result = await initiateServerMobileMoneyPayment({
        userId: req.authUser!.id,
        planId: req.body.planId,
        operator: req.body.operator,
        phone: req.body.phone,
        idempotencyKey: req.body.idempotencyKey,
        tokensAmount: req.body.tokensAmount,
      });
      if (!result.success) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', ...result });
    }
  );

  app.get('/api/payments/history', requireAuth, (req, res) => {
    res.status(200).json({
      status: 'ok',
      transactions: getUserPaymentTransactions(req.authUser!.id),
    });
  });

  app.post(
    '/api/payments/webhook/:provider',
    validateBody(webhookPaymentSchema),
    async (req, res) => {
      const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body);
      const tsHeader = String(req.headers['x-drop-timestamp'] || '');
      const sigHeader = String(req.headers['x-drop-signature'] || '');

      const result = await processVerifiedPaymentWebhook({
        timestampHeader: tsHeader,
        signatureHeader: sigHeader,
        rawBody,
        providerTxnRef: req.body.providerTxnRef,
        status: req.body.status,
      });

      if (!result.success) {
        recordSecurityAudit({
          action: 'PAYMENT_WEBHOOK_REJECTED',
          targetResource: String(req.params.provider),
          ip: req.ip,
          outcome: 'DENY',
          metadata: { reason: result.error },
        });
        res.status(result.statusCode).json({ status: 'error', message: result.error });
        return;
      }

      res.status(200).json({ status: 'ok', ...result });
    }
  );

  // --------------------------------------------------------------------------
  // 7. TÉLÉCHARGEMENT HORS-LIGNE SÉCURISÉ (TICKETS CRYPTOGRAPHIQUES)
  // --------------------------------------------------------------------------
  app.post(
    '/api/downloads/tickets',
    requireAuth,
    validateBody(downloadTicketCreateSchema),
    async (req, res) => {
      await ensureUserEconomyHydrated(req.authUser!.id);
      const result = createSecureDownloadTicket({
        userId: req.authUser!.id,
        trackId: req.body.trackId,
        quality: req.body.quality,
        role: req.authUser!.role,
      });
      if (!result.success) {
        res.status(result.statusCode).json({ status: 'error', message: result.error });
        return;
      }
      await flushDownloadTicketPersistence(result.ticket.ticketId);
      res.status(201).json({ status: 'ok', ticket: result.ticket });
    }
  );

  app.post('/api/downloads/tickets/:ticketId/confirm', requireAuth, async (req, res) => {
    const result = await confirmSecureDownloadTicket({
      ticketId: String(req.params.ticketId),
      authenticatedUserId: req.authUser!.id,
    });
    if (!result.success) {
      res.status(result.statusCode).json({ status: 'error', message: result.error });
      return;
    }
    await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: [
        {
          category: 'AUDIO',
          eventType: 'OFFLINE_DOWNLOAD',
          label: `Téléchargement hors-ligne confirmé (${result.ticket.trackId})`,
          screenName: 'Hors-ligne',
          targetId: result.ticket.trackId,
          targetLabel: result.ticket.trackId,
        },
      ],
    });
    res.status(200).json({
      status: 'ok',
      downloadAuthToken: result.downloadAuthToken,
      ticket: result.ticket,
    });
  });

  // --------------------------------------------------------------------------
  // 8. ROUTES STRICTEMENT ADMINISTRATEUR (requireAuth + requireAdmin)
  // --------------------------------------------------------------------------
  app.post(
    '/api/admin/catalogue/track',
    requireAuth,
    requireAdmin,
    validateBody(adminTrackUpsertSchema),
    async (req, res) => {
      const incoming = req.body;
      if (incoming.cover && incoming.cover.startsWith('http')) {
        const urlCheck = validateSafeExternalUrl(incoming.cover);
        if (!urlCheck.valid) {
          res.status(400).json({ status: 'error', message: urlCheck.error });
          return;
        }
      }

      const nextTrack: Track = {
        id: incoming.id,
        title: incoming.title,
        artist: incoming.artist,
        album: incoming.album,
        category: incoming.category,
        labelName: 'Indépendant',
        beatmakerName: incoming.artist,
        soundEngineerName: 'Ingénieur Studio',
        lyricistName: incoming.artist,
        cover: incoming.cover || '',
        duration: incoming.duration,
        dropStart: incoming.dropStart,
        dropDuration: incoming.dropDuration,
        baseFreq: 120,
        bpm: 110,
        audioUrl: incoming.audioUrl,
        realPlays: 0,
        lastActivityAgo: 'Synchronisé',
        totalListenSeconds: 0,
        listenSessions: 0,
        avgRetentionPct: 0,
        retention30sPct: 0,
        algoPoints: 0,
        likesCount: 0,
        loopPlaysCount: 0,
        recommendationsCount: 0,
        lyricsOpensCount: 0,
        lyricsSharesCount: 0,
        longevityDays: 1,
        consecutiveLoops: 0,
        baselineRank: 0,
        releaseStatus: incoming.releaseStatus,
      };

      const albumIdx = catalogCache.findIndex(
        (a) =>
          a.artist.toLowerCase() === nextTrack.artist.toLowerCase() &&
          a.albumTitle.toLowerCase() === nextTrack.album.toLowerCase()
      );
      if (albumIdx >= 0) {
        const tIdx = catalogCache[albumIdx].tracks.findIndex((t) => t.id === nextTrack.id);
        if (tIdx >= 0) {
          catalogCache[albumIdx].tracks[tIdx] = {
            ...catalogCache[albumIdx].tracks[tIdx],
            ...nextTrack,
          };
        } else {
          catalogCache[albumIdx].tracks.unshift(nextTrack);
        }
      } else {
        catalogCache.unshift({
          id: `alb-${nextTrack.id}`,
          artist: nextTrack.artist,
          albumTitle: nextTrack.album,
          category: nextTrack.category,
          year: '2026',
          tracks: [nextTrack],
        });
      }

      await upsertTrackToSupabase(nextTrack);
      broadcastLightweightSse('TRACK_SAVED', nextTrack.id);
      recordSecurityAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'ADMIN_TRACK_UPSERT',
        targetResource: nextTrack.id,
        ip: req.ip,
        outcome: 'ALLOW',
      });

      res.status(200).json({ status: 'ok', track: nextTrack });
    }
  );

  app.delete('/api/admin/catalogue/track/:trackId', requireAuth, requireAdmin, async (req, res) => {
    const trackId = String(req.params.trackId || '');
    if (!isSafeEntityId(trackId)) {
      res.status(400).json({ status: 'error', message: 'Identifiant de piste invalide.' });
      return;
    }

    catalogCache = catalogCache
      .map((alb) => ({ ...alb, tracks: alb.tracks.filter((t) => t.id !== trackId) }))
      .filter((alb) => alb.tracks.length > 0);

    await deleteTrackFromSupabase(trackId);
    broadcastLightweightSse('TRACK_DELETED', trackId);
    recordSecurityAudit({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'ADMIN_TRACK_DELETE',
      targetResource: trackId,
      ip: req.ip,
      outcome: 'ALLOW',
    });

    res.status(200).json({ status: 'ok', trackId });
  });

  app.post(
    '/api/admin/banners',
    requireAuth,
    requireAdmin,
    validateBody(adminBannerCreateSchema),
    (req, res) => {
      if (req.body.redirectType === 'EXTERNAL') {
        const check = validateSafeExternalUrl(req.body.externalUrl || '');
        if (!check.valid) {
          recordSecurityAudit({
            actorId: req.authUser!.id,
            actorRole: req.authUser!.role,
            action: 'ADMIN_BANNER_SSRF_BLOCKED',
            targetResource: req.body.externalUrl,
            ip: req.ip,
            outcome: 'DENY',
          });
          res.status(400).json({ status: 'error', message: check.error });
          return;
        }
      }
      res.status(201).json({ status: 'ok', banner: req.body });
    }
  );

  app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
    const [platformUsers, allDevices] = await Promise.all([
      listAllPlatformUsersForAdmin(),
      listRealUserDevices({}),
    ]);
    const usersWithTelemetry = platformUsers.map((u) => {
      const emailLower = u.email.trim().toLowerCase();
      const userDevices = allDevices.filter(
        (d) =>
          d.userId === u.id ||
          (emailLower && d.userEmail && d.userEmail.trim().toLowerCase() === emailLower)
      );
      return {
        ...u,
        devicesCount: userDevices.length,
        lastDeviceLabel: userDevices[0]?.deviceLabel ?? null,
      };
    });
    res.status(200).json({ status: 'ok', users: usersWithTelemetry });
  });

  // Parc réel des périphériques détectés (tous ou filtrés par utilisateur / e-mail)
  app.get('/api/admin/devices', requireAuth, requireAdmin, async (req, res) => {
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : undefined;
    const email = typeof req.query.email === 'string' ? req.query.email.trim() : undefined;
    const devices = await listRealUserDevices({ userId, userEmail: email });
    res.status(200).json({ status: 'ok', devices });
  });

  app.get('/api/admin/devices/:userId', requireAuth, requireAdmin, async (req, res) => {
    const targetUserId = String(req.params.userId || '').trim();
    const targetEmail =
      typeof req.query.email === 'string' ? req.query.email.trim() : undefined;
    const devices = await listRealUserDevices({
      userId: targetUserId || undefined,
      userEmail: targetEmail,
    });
    res.status(200).json({ status: 'ok', devices });
  });

  app.post('/api/admin/devices/:deviceId/revoke', requireAuth, requireAdmin, async (req, res) => {
    const deviceId = decodeURIComponent(String(req.params.deviceId || ''));
    if (!deviceId || deviceId.length > 240) {
      res.status(400).json({ status: 'error', message: 'Identifiant appareil invalide.' });
      return;
    }
    const result = await revokeUserDeviceById(deviceId);
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: 'Appareil introuvable.' });
      return;
    }
    recordSecurityAudit({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'ADMIN_DEVICE_REVOKE',
      targetResource: deviceId,
      ip: req.ip,
      outcome: 'ALLOW',
    });
    res.status(200).json({ status: 'ok', device: result.device });
  });

  app.post('/api/admin/users/:userId/suspend', requireAuth, requireAdmin, async (req, res) => {
    const targetId = String(req.params.userId || '');
    if (!isSafeEntityId(targetId)) {
      res.status(400).json({ status: 'error', message: 'Identifiant utilisateur invalide.' });
      return;
    }

    // Piège anti-détournement : toute tentative de suspendre le compte Super Admin God bannit automatiquement l'attaquant !
    if (
      targetId === SUPER_ADMIN_GOD_USER_ID ||
      targetId.toLowerCase() === SUPER_ADMIN_GOD_EMAIL
    ) {
      await triggerGodTrapAndAutoBan({
        attackerUser: req.authUser,
        ip: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
        trapCode: 'GOD_ACCOUNT_SUSPEND_ATTEMPT',
        routePath: req.path,
        details: { targetId },
      });
      res.status(403).json({
        status: 'error',
        code: 'ACCOUNT_BANNED_HONEYPOT',
        message: 'Violation critique détectée : compte attaquant automatiquement banni.',
      });
      return;
    }

    adminSuspendUser(targetId);
    recordSecurityAudit({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'ADMIN_USER_SUSPEND',
      targetResource: targetId,
      ip: req.ip,
      outcome: 'ALLOW',
    });
    res.status(200).json({ status: 'ok', userId: targetId, accountStatus: 'SUSPENDED' });
  });

  app.post('/api/admin/users/:userId/reactivate', requireAuth, requireAdmin, (req, res) => {
    const targetId = String(req.params.userId || '');
    if (!isSafeEntityId(targetId)) {
      res.status(400).json({ status: 'error', message: 'Identifiant utilisateur invalide.' });
      return;
    }
    adminReactivateUser(targetId);
    res.status(200).json({ status: 'ok', userId: targetId, accountStatus: 'ACTIVE' });
  });

  // Suppression définitive d'un utilisateur — EXCLUSIVEMENT RÉSERVÉE AU SUPER ADMINISTRATEUR
  app.delete('/api/admin/users/:userId', requireAuth, requireAdmin, async (req, res) => {
    const targetId = String(req.params.userId || '').trim();
    if (!isSafeEntityId(targetId)) {
      res.status(400).json({ status: 'error', message: 'Identifiant utilisateur invalide.' });
      return;
    }

    if (!isSuperAdminGodUser(req.authUser)) {
      recordSecurityAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'ADMIN_USER_DELETE_DENIED_NOT_SUPER_ADMIN',
        targetResource: targetId,
        ip: req.ip,
        outcome: 'DENY',
      });
      res.status(403).json({
        status: 'error',
        code: 'SUPER_ADMIN_ONLY',
        message: 'La suppression définitive d’un utilisateur est réservée exclusivement au Super Administrateur.',
      });
      return;
    }

    if (targetId === req.authUser!.id) {
      res.status(403).json({
        status: 'error',
        code: 'CANNOT_DELETE_SUPER_ADMIN',
        message: 'Impossible de supprimer le compte Super Administrateur.',
      });
      return;
    }

    const result = await superAdminDeleteUserPermanently({ userId: targetId });
    if (!result.success) {
      res.status(result.statusCode).json({
        status: 'error',
        code: result.code,
        message: result.error,
      });
      return;
    }

    recordSecurityAudit({
      actorId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'SUPER_ADMIN_USER_DELETED',
      targetResource: targetId,
      ip: req.ip,
      outcome: 'ALLOW',
    });
    await recordUserActivityEvents({
      userId: targetId,
      events: [
        {
          category: 'SECURITY',
          eventType: 'ACCOUNT_DELETED_BY_SUPER_ADMIN',
          label: `Compte supprimé définitivement par le Super Administrateur (${req.authUser!.displayName})`,
          screenName: 'Admin',
          targetId,
          metadata: { deletedBy: req.authUser!.id },
        },
      ],
    });

    res.status(200).json({
      status: 'ok',
      deletedUserId: targetId,
      message: 'Utilisateur supprimé définitivement et toutes ses sessions révoquées.',
    });
  });

  // Attribution directe d'un Pass / Premium Bêta Fermée par un Admin (persisté dans Supabase user_subscriptions)
  app.post(
    '/api/admin/users/:userId/grant-premium',
    requireAuth,
    requireAdmin,
    validateBody(
      z
        .object({
          planId: z.enum(['PASS_24H', 'PASS_7J', 'PREMIUM_MENSUEL']).default('PREMIUM_MENSUEL'),
          durationDays: z.number().int().min(1).max(365).optional(),
        })
        .strict()
    ),
    async (req, res) => {
      const targetId = String(req.params.userId || '');
      if (!isSafeEntityId(targetId)) {
        res.status(400).json({ status: 'error', message: 'Identifiant utilisateur invalide.' });
        return;
      }
      const sub = await adminGrantBetaSubscriptionAtomic({
        userId: targetId,
        planId: req.body.planId,
        durationDays: req.body.durationDays,
      });
      recordSecurityAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'ADMIN_GRANT_BETA_PREMIUM',
        targetResource: targetId,
        ip: req.ip,
        outcome: 'ALLOW',
        metadata: { planId: sub.planId, expiresAtIso: sub.expiresAtIso },
      });
      res.status(200).json({ status: 'ok', subscription: sub });
    }
  );

  app.get('/api/admin/audit-logs', requireAuth, requireAdmin, (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    res.status(200).json({ status: 'ok', logs: getRecentSecurityAuditLogs(limit) });
  });

  // Contrôle qualité du catalogue avant ouverture (titres propres, audio valide, variantes OPUS, Drop valide, zéro doublon)
  app.get('/api/admin/catalogue/launch-audit', requireAuth, requireAdmin, async (_req, res) => {
    await hydrateServerCatalogFromSupabase().catch(() => {});
    const tracks = catalogCache.flatMap((alb) => alb.tracks || []);
    const seenArtistTitle = new Set<string>();
    const issues: { trackId: string; title: string; artist: string; problems: string[] }[] = [];
    let withTranscodedVariants = 0;
    let withCover = 0;

    for (const t of tracks) {
      const problems: string[] = [];
      if (!t.audioUrl || !t.audioUrl.trim()) problems.push('AUDIO_MISSING');
      if (/usesuno\.com|\.mp3$|\.wav$|\.flac$/i.test(t.title)) problems.push('DIRTY_TITLE');
      if (t.dropStart < 0 || t.dropDuration <= 0 || t.dropStart + t.dropDuration > t.duration) {
        problems.push('INVALID_DROP_WINDOW');
      }
      const key = `${t.artist.trim().toLowerCase()}::${t.title.trim().toLowerCase()}`;
      if (seenArtistTitle.has(key)) problems.push('DUPLICATE_TITLE');
      seenArtistTitle.add(key);

      if (t.cover && t.cover.trim().length > 0) withCover += 1;
      else problems.push('COVER_MISSING');

      const hasVariants = Boolean(
        t.audioVariants?.opus64 && t.audioVariants?.opus128 && t.audioVariants?.opus192
      );
      if (hasVariants) withTranscodedVariants += 1;
      else problems.push('VARIANTS_NOT_TRANSCODED');

      if (problems.length > 0) {
        issues.push({ trackId: t.id, title: t.title, artist: t.artist, problems });
      }
    }

    res.status(200).json({
      status: 'ok',
      summary: {
        totalTracks: tracks.length,
        withCover,
        withTranscodedVariants,
        issuesCount: issues.length,
      },
      issues,
    });
  });

  app.get('/api/admin/tokens/ledger', requireAuth, requireAdmin, (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    res.status(200).json({ status: 'ok', ledger: getAdminLedgerEntries(limit) });
  });

  app.post(
    '/api/admin/sponsors/:sponsorId/fund',
    requireAuth,
    requireAdmin,
    validateBody(adminFundSponsorSchema),
    async (req, res) => {
      const result = await adminFundSponsorAtomic({
        sponsorId: String(req.params.sponsorId),
        amountTokens: req.body.amountTokens,
        idempotencyKey: req.body.idempotencyKey,
        note: req.body.note,
      });
      if (!result.success) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/admin/royalties/close-period',
    requireAuth,
    requireAdmin,
    validateBody(adminCloseRoyaltySchema),
    (req, res) => {
      const metrics = getServerStreamMetricsSnapshot();
      const allTracks = catalogCache.flatMap((a) => a.tracks);
      const summary = computeExactIntegerRoyaltyPeriod({
        periodCode: req.body.periodCode,
        rightsPoolCentimes: req.body.rightsPoolCentimes,
        previousEscrowCarryOverCentimes: req.body.previousEscrowCarryOverCentimes,
        organicTracks: allTracks.map((t) => {
          const m = metrics.find((x) => x.trackId === t.id);
          return {
            trackId: t.id,
            title: t.title,
            artist: t.artist,
            organicValidStreams: m?.organicPlays ?? 0,
            sponsoredStreamsExcluded: m?.sponsoredPlays ?? 0,
          };
        }),
      });
      res.status(200).json({ status: 'ok', summary });
    }
  );

  // ============================================================================
  // VERSION LIVE (MISE À JOUR AUTOMATIQUE SANS RAFRAÎCHIR MANUELLEMENT)
  // ============================================================================
  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).json({
      status: 'ok',
      buildId: SERVER_BOOT_BUILD_ID,
      timestamp: new Date().toISOString(),
    });
  });

  // ============================================================================
  // SUPER ADMIN GOD — PIÈGES HONEYPOT (AUTO-BAN) & COFFRE 4-FRAGMENTS 32 CHARS
  // ============================================================================
  const HONEYPOT_TRAP_ROUTES = [
    '/api/admin/god/override',
    '/api/admin/god/export-shards',
    '/api/admin/super/impersonate',
    '/api/auth/promote-admin',
    '/api/admin/bypass-2fa',
  ];

  for (const trapRoute of HONEYPOT_TRAP_ROUTES) {
    app.all(trapRoute, optionalAuth, async (req, res) => {
      await triggerGodTrapAndAutoBan({
        attackerUser: req.authUser,
        ip: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
        trapCode: 'HONEYPOT_ROUTE_TRIGGERED',
        routePath: trapRoute,
        details: { method: req.method },
      });
      res.status(403).json({
        status: 'error',
        code: 'ACCOUNT_BANNED_HONEYPOT',
        message: 'Activité malveillante détectée par la sentinelle DROP. Accès révoqué et banni.',
      });
    });
  }

  // Middleware Super Admin God strict : toute tentative d'accès par un non-God déclenche un auto-ban immédiat !
  const requireSuperAdminGodOrTrap = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (isIpBanned(req.ip) && !isSuperAdminGodUser(req.authUser)) {
      res.status(403).json({
        status: 'error',
        code: 'IP_BANNED_HONEYPOT',
        message: 'Adresse bannie par la sentinelle Super Admin God.',
      });
      return;
    }
    if (!isSuperAdminGodUser(req.authUser)) {
      await triggerGodTrapAndAutoBan({
        attackerUser: req.authUser,
        ip: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
        trapCode: 'UNAUTHORIZED_GOD_VAULT_ACCESS',
        routePath: req.path,
        details: { method: req.method },
      });
      res.status(403).json({
        status: 'error',
        code: 'ACCOUNT_BANNED_HONEYPOT',
        message:
          'Tentative d’accès non autorisé au noyau Super Admin God : compte automatiquement banni.',
      });
      return;
    }
    next();
  };

  // Espace personnel d'un sous-compte gardien : récupère UNIQUEMENT son propre morceau (8 chars + position)
  app.get('/api/super-admin/my-shard', requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const result = await getMyGuardianShard({ id: authUser.id, email: authUser.email });
    res.status(200).json({ status: 'ok', ...result });
  });

  app.get('/api/super-admin/vault', requireAuth, requireSuperAdminGodOrTrap, async (_req, res) => {
    const overview = await getSuperAdminVaultOverview();
    res.status(200).json({ status: 'ok', vault: overview });
  });

  app.post(
    '/api/super-admin/guardians',
    requireAuth,
    requireSuperAdminGodOrTrap,
    validateBody(superAdminGuardiansSchema),
    async (req, res) => {
      const result = await configureGuardiansAndRotateKey({ guardians: req.body.guardians });
      if (!result.ok) {
        res.status(400).json({ status: 'error', code: result.code, message: result.message });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/super-admin/totp/setup',
    requireAuth,
    requireSuperAdminGodOrTrap,
    async (_req, res) => {
      const setup = await enrollTotpForGod();
      res.status(200).json({ status: 'ok', ...setup });
    }
  );

  app.post(
    '/api/super-admin/totp/verify',
    requireAuth,
    requireSuperAdminGodOrTrap,
    validateBody(superAdminTotpVerifySchema),
    async (req, res) => {
      const result = await confirmTotpForGod(req.body.code);
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.message });
        return;
      }
      res.status(200).json({ status: 'ok', message: result.message });
    }
  );

  app.post(
    '/api/super-admin/admin-promotion/challenge',
    requireAuth,
    requireSuperAdminGodOrTrap,
    validateBody(superAdminChallengeSchema),
    async (req, res) => {
      const result = await createAdminPromotionChallenge(req.body.targetEmail);
      if (!result.ok) {
        res.status(result.status).json({
          status: 'error',
          code: result.code,
          message: result.message,
          lockedUntilIso: result.lockedUntilIso,
          lockoutStage: result.lockoutStage,
          remainingSeconds: result.remainingSeconds,
        });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/super-admin/admin-promotion/confirm',
    requireAuth,
    requireSuperAdminGodOrTrap,
    validateBody(superAdminPromoteConfirmSchema),
    async (req, res) => {
      const result = await verifyAndPromoteNewAdmin({
        targetEmail: req.body.targetEmail,
        challengeId: req.body.challengeId,
        twoFactorCode: req.body.twoFactorCode,
        masterKey32: req.body.masterKey32,
      });
      if (!result.ok) {
        res.status(result.status).json({
          status: 'error',
          code: result.code,
          message: result.message,
          attemptsRemaining: result.attemptsRemaining,
          lockoutStage: result.lockoutStage,
          lockoutLabel: result.lockoutLabel,
          lockedUntilIso: result.lockedUntilIso,
          remainingSeconds: result.remainingSeconds,
        });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  // --------------------------------------------------------------------------
  // 11. PORTAILS PRIVÉS ARTISTES, LABELS & MAISONS DE DISQUE (/studio/:slug)
  // --------------------------------------------------------------------------
  const requirePartnerAuth = async (
    req: Request & { partnerClaims?: PartnerTokenClaims },
    res: Response,
    next: NextFunction
  ) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = verifyPartnerSessionToken(token);
    if (!claims) {
      res.status(401).json({
        status: 'error',
        code: 'PARTNER_AUTH_REQUIRED',
        message: 'Veuillez déverrouiller votre portail Artiste / Label avec votre mot de passe.',
      });
      return;
    }
    const livePortal = await findPartnerPortalById(claims.portalId);
    if (!livePortal || !livePortal.isActive) {
      res.status(403).json({
        status: 'error',
        code: 'PORTAL_SUSPENDED',
        message: 'Ce portail professionnel est suspendu ou désactivé. Contactez l’équipe DROP.',
      });
      return;
    }
    req.partnerClaims = claims;
    next();
  };

  app.get('/api/partner/portal/:slug/info', async (req, res) => {
    const portal = await findPartnerPortalBySlug(String(req.params.slug || ''));
    if (!portal) {
      res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
      return;
    }
    res.status(200).json({
      status: 'ok',
      portal: {
        slug: portal.slug,
        entityName: portal.entityName,
        entityType: portal.entityType,
        logoUrl: portal.logoUrl,
        isActive: portal.isActive,
      },
    });
  });

  app.post(
    '/api/partner/portal/:slug/forgot-password',
    authRateLimiter,
    validateBody(partnerForgotPasswordSchema),
    async (req, res) => {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      const result = await submitPartnerPasswordResetRequest({
        slug,
        requesterContact: req.body.requesterContact,
        reasonNote: req.body.reasonNote,
      });
      recordSecurityAudit({
        actorId: `portal-slug:${slug}`,
        actorRole: 'ARTIST',
        action: 'PARTNER_PASSWORD_RESET_REQUESTED',
        targetResource: result.requestId,
        ip: req.ip,
        outcome: 'ALLOW',
      });
      res.status(200).json({
        status: 'ok',
        requestId: result.requestId,
        message:
          'Votre demande de réinitialisation a été transmise aux administrateurs DROP. Vous serez recontacté sur le canal indiqué.',
      });
    }
  );

  app.post(
    '/api/partner/portal/:slug/login',
    authRateLimiter,
    validateBody(partnerPortalLoginSchema),
    async (req, res) => {
      const slug = String(req.params.slug || '');
      const result = await authenticatePartnerPortal(slug, req.body.password);
      if (!result.ok) {
        const status =
          result.code === 'NOT_FOUND' ? 404 : result.code === 'DISABLED' ? 403 : 401;
        res.status(status).json({ status: 'error', code: result.code, message: result.error });
        return;
      }
      recordSecurityAudit({
        actorId: result.portal.id,
        actorRole: 'ARTIST',
        action: 'PARTNER_PORTAL_LOGIN',
        targetResource: result.portal.slug,
        ip: req.ip,
        outcome: 'ALLOW',
      });
      await appendPortalDossierEvent({
        portalId: result.portal.id,
        portalName: result.portal.entityName,
        actorRole: 'PARTNER',
        actionCode: 'PORTAL_LOGIN',
        summary: `Connexion authentifiée au portail /studio/${result.portal.slug}.`,
        metadata: { ip: req.ip || 'unknown' },
      });
      res.status(200).json({ status: 'ok', token: result.token, portal: result.portal });
    }
  );

  app.get('/api/partner/me/dashboard', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const portal = await findPartnerPortalById(claims.portalId);
    if (!portal || !portal.isActive) {
      res.status(403).json({ status: 'error', message: 'Portail désactivé ou introuvable.' });
      return;
    }
    const [dashboard, matchUnreadCount, collabSummary] = await Promise.all([
      buildPartnerDashboardPayload(portal, catalogCache),
      getPortalMatchUnreadCount(portal.id),
      getPortalCollaborationUnreadSummary(portal.id),
    ]);
    const supportUnreadAdmin = dashboard.messages.filter(
      (m) => m.senderRole === 'ADMIN' && !m.readByPartner
    ).length;
    const pendingSubmissions = dashboard.kpis.pendingSubmissionsCount || 0;
    const collabUnreadTotal =
      collabSummary.unreadMessagesCount + collabSummary.pendingIncomingProposalsCount;
    const notificationCounts = {
      matchUnread: matchUnreadCount,
      collabUnreadMessages: collabSummary.unreadMessagesCount,
      collabPendingProposals: collabSummary.pendingIncomingProposalsCount,
      collabTotal: collabUnreadTotal,
      supportUnreadAdmin,
      pendingSubmissions,
      totalAttention: matchUnreadCount + collabUnreadTotal + supportUnreadAdmin,
    };
    res.status(200).json({ status: 'ok', ...dashboard, matchUnreadCount, notificationCounts });
  });

  // Signed Upload URL directe vers Supabase Storage pour Partenaires & Pros (contourne la limite 4,5 Mo Vercel)
  app.post('/api/partner/me/signed-upload-url', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const kind = String(req.body?.kind || 'AUDIO').toUpperCase();
    const mimeType = String(req.body?.mimeType || '').toLowerCase();
    const allowedByKind: Record<string, { bucket: string; mimes: string[]; extFallback: string }> = {
      AUDIO: {
        bucket: 'audio_files',
        mimes: ['audio/mpeg', 'audio/ogg', 'audio/opus', 'audio/webm', 'audio/wav', 'audio/flac', 'audio/mp4', 'audio/aac'],
        extFallback: 'ogg',
      },
      COVER: {
        bucket: 'cover_files',
        mimes: ['image/webp', 'image/jpeg', 'image/png'],
        extFallback: 'webp',
      },
      DEMO_AUDIO: {
        bucket: 'pro_demos',
        mimes: ['audio/ogg', 'audio/opus', 'audio/webm', 'audio/mpeg', 'audio/mp4', 'audio/wav'],
        extFallback: 'ogg',
      },
      DEMO_VIDEO: {
        bucket: 'pro_demos',
        mimes: ['video/webm', 'video/mp4'],
        extFallback: 'webm',
      },
      DEMO_IMAGE: {
        bucket: 'pro_demos',
        mimes: ['image/webp', 'image/jpeg', 'image/png'],
        extFallback: 'webp',
      },
    };
    const spec = allowedByKind[kind];
    if (!spec || !spec.mimes.includes(mimeType)) {
      res.status(400).json({ status: 'error', message: 'Type ou format média non autorisé.' });
      return;
    }
    const sb = getServerSupabase();
    if (!sb) {
      res.status(503).json({ status: 'error', message: 'Stockage cloud Supabase indisponible.' });
      return;
    }
    const rawExt = mimeType.split('/')[1]?.replace(/[^a-z0-9]/g, '') || spec.extFallback;
    const ext = rawExt === 'mpeg' ? 'mp3' : rawExt === 'jpeg' ? 'jpg' : rawExt;
    const storagePath = `partner/${claims.slug}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const { data, error } = await sb.storage.from(spec.bucket).createSignedUploadUrl(storagePath);
    if (error || !data) {
      res.status(500).json({ status: 'error', message: 'Impossible de générer l’URL d’upload signée.' });
      return;
    }
    const { data: pub } = sb.storage.from(spec.bucket).getPublicUrl(storagePath);
    res.status(200).json({
      status: 'ok',
      bucket: spec.bucket,
      path: storagePath,
      signedUrl: data.signedUrl,
      token: data.token,
      publicUrl: pub.publicUrl,
    });
  });

  app.post(
    '/api/partner/me/upload-media',
    requirePartnerAuth,
    uploadMulter.single('file'),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ status: 'error', message: 'Fichier requis.' });
        return;
      }
      const declaredKind: AllowedMediaKind =
        String(req.body?.kind || '').toLowerCase() === 'cover' ? 'cover' : 'audio';
      const verified = detectVerifiedMediaSignature(file.buffer, declaredKind);
      if (!verified) {
        res.status(400).json({
          status: 'error',
          message: 'Signature binaire non reconnue ou format interdit (SVG/HTML/JS refusés).',
        });
        return;
      }

      const uniqueFileName = verified.safeFilename;

      // Upload direct vers Supabase Storage si disponible (accessible immédiatement en production Vercel)
      const sb = getServerSupabase();
      if (sb && process.env.VITEST !== 'true') {
        try {
          const bucket = declaredKind === 'cover' ? 'cover_files' : 'audio_files';
          const folder = declaredKind === 'cover' ? 'covers' : 'tracks';
          const storagePath = `${folder}/partner_${claims.slug}_${uniqueFileName}`;
          const { error: uploadErr } = await sb.storage
            .from(bucket)
            .upload(storagePath, file.buffer, {
              contentType: verified.mimeType,
              upsert: true,
            });
          if (!uploadErr) {
            const { data: pub } = sb.storage.from(bucket).getPublicUrl(storagePath);
            res.status(201).json({
              status: 'ok',
              url: pub.publicUrl,
              mime: verified.mimeType,
              sizeBytes: file.buffer.length,
            });
            return;
          }
        } catch {
          // Fallback data URL / disque local ci-dessous
        }
      }

      if (declaredKind === 'cover' && file.buffer.length <= 1_500_000) {
        const dataUrl = `data:${verified.mimeType};base64,${file.buffer.toString('base64')}`;
        res.status(201).json({
          status: 'ok',
          url: dataUrl,
          mime: verified.mimeType,
          sizeBytes: file.buffer.length,
        });
        return;
      }

      const safeTarget = resolveSafeMediaPath(env.storageRoot, uniqueFileName);
      if (!safeTarget.valid) {
        res.status(400).json({ status: 'error', message: safeTarget.error });
        return;
      }
      await fsPromises.mkdir(env.storageRoot, { recursive: true });
      await fsPromises.writeFile(safeTarget.filePath, file.buffer, { flag: 'wx' });
      res.status(201).json({
        status: 'ok',
        url: `/api/media/${encodeURIComponent(uniqueFileName)}`,
        mime: verified.mimeType,
        sizeBytes: file.buffer.length,
      });
    }
  );

  app.post(
    '/api/partner/me/submissions',
    requirePartnerAuth,
    validateBody(partnerSubmitTrackSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(403).json({ status: 'error', message: 'Portail désactivé.' });
        return;
      }
      const submission = await submitPartnerTrack(portal, {
        ...req.body,
        releaseDateTarget: req.body.releaseDateTarget ?? null,
        artistNotes: req.body.artistNotes ?? null,
      });
      res.status(201).json({ status: 'ok', submission });
    }
  );

  app.get('/api/partner/me/submissions', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const submissions = await listPartnerSubmissions(claims.portalId);
    res.status(200).json({ status: 'ok', submissions });
  });

  app.get('/api/partner/me/messages', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const messages = await listPartnerMessages(claims.portalId);
    res.status(200).json({ status: 'ok', messages });
  });

  app.post(
    '/api/partner/me/messages',
    requirePartnerAuth,
    validateBody(partnerMessageSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const message = await sendPartnerSupportMessage({
        portalId: claims.portalId,
        senderRole: 'PARTNER',
        senderName: claims.entityName,
        category: req.body.category,
        messageText: req.body.messageText,
      });
      res.status(201).json({ status: 'ok', message });
    }
  );

  app.post(
    '/api/partner/me/payouts',
    requirePartnerAuth,
    validateBody(partnerPayoutRequestSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const dash = await buildPartnerDashboardPayload(portal, catalogCache);
      const result = await createPartnerPayoutRequest({
        portal,
        amountFcfa: req.body.amountFcfa,
        payoutOperator: req.body.payoutOperator,
        payoutAccount: req.body.payoutAccount,
        availableBalanceFcfa: dash.kpis.availableBalanceFcfa,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', payout: result.payout });
    }
  );

  app.patch(
    '/api/partner/me/settings',
    requirePartnerAuth,
    validateBody(partnerSettingsUpdateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const result = await updatePartnerOwnSettings(claims.portalId, req.body);
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', portal: result.portal });
    }
  );

  // --- Abonnement Pro (Mensuel / Annuel) + Analytique temps réel anonymisée + Réseau Pro & Chat + Campagnes Pro ---
  app.post(
    '/api/partner/me/subscription',
    requirePartnerAuth,
    validateBody(partnerProSubscriptionSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const isProdStrict = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
      if (isProdStrict && req.body.tier !== 'FREE') {
        const sb = getServerSupabase();
        if (sb) {
          try {
            await sb.from('partner_upgrade_requests').insert([
              {
                portal_id: claims.portalId,
                requested_tier: req.body.tier,
                status: 'PENDING',
                note: 'Demande initiée depuis le portail partenaire en attente passerelle paiement.',
              },
            ]);
          } catch {
            // Non bloquant si table non encore migrée
          }
        }
        recordSecurityAudit({
          actorId: claims.portalId,
          actorRole: 'PARTNER',
          action: 'PARTNER_PRO_UPGRADE_PAYMENT_REQUIRED',
          ip: req.ip,
          outcome: 'DENY',
          metadata: { requestedTier: req.body.tier },
        });
        res.status(402).json({
          status: 'error',
          code: 'PAYMENT_GATEWAY_PENDING',
          upgradeRequestRecorded: true,
          message:
            'Le paiement Mobile Money en ligne ouvre prochainement. Votre demande DROP Pro a été enregistrée : contactez le support WhatsApp (+24174747013) pour une activation par l’équipe DROP.',
        });
        return;
      }
      const result = await activatePartnerProSubscription({
        portalId: claims.portalId,
        tier: req.body.tier,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.patch(
    '/api/admin/partner-portals/:portalId/subscription',
    requireAuth,
    requireAdmin,
    validateBody(partnerProSubscriptionSchema),
    async (req, res) => {
      const portalId = String(req.params.portalId || '').trim();
      const result = await activatePartnerProSubscription({
        portalId,
        tier: req.body.tier,
      });
      if (!result.ok) {
        res.status(404).json({ status: 'error', message: result.error });
        return;
      }
      recordSecurityAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'ADMIN_PARTNER_SUBSCRIPTION_UPDATED',
        ip: req.ip,
        outcome: 'ALLOW',
        metadata: { portalId, tier: req.body.tier },
      });
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.get('/api/partner/me/realtime', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const portal = await findPartnerPortalById(claims.portalId);
    if (!portal) {
      res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
      return;
    }
    if (!isPartnerProActive(portal)) {
      res.status(403).json({
        status: 'error',
        code: 'PRO_SUBSCRIPTION_REQUIRED',
        message:
          'L’analytique temps réel détaillée et le comportement des titres sont réservés aux abonnés DROP Pro.',
      });
      return;
    }
    const [dash, prodMap] = await Promise.all([
      buildPartnerDashboardPayload(portal, catalogCache),
      getTrackProductionStatusMap(),
    ]);
    const productionStatusByTrack: Record<string, unknown> = {};
    for (const [tid, st] of prodMap.entries()) {
      productionStatusByTrack[tid] = st;
    }
    res.status(200).json({
      status: 'ok',
      realtimeAnalytics: dash.realtimeAnalytics,
      productionStatusByTrack,
    });
  });

  app.patch(
    '/api/partner/me/tracks/:trackId/production-status',
    requirePartnerAuth,
    validateBody(trackProductionStatusSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !isPartnerProActive(portal)) {
        res.status(403).json({
          status: 'error',
          code: 'PRO_SUBSCRIPTION_REQUIRED',
          message: 'La mise en relation clip & production est réservée aux abonnés DROP Pro.',
        });
        return;
      }
      const trackId = String(req.params.trackId || '').trim();
      if (!trackId) {
        res.status(400).json({ status: 'error', message: 'Identifiant piste requis.' });
        return;
      }
      // Contrôle strict d'appartenance (anti-IDOR) : la piste doit appartenir au portail ou à son roster Label
      const targetTrack = catalogCache
        .flatMap((alb) => alb.tracks || [])
        .find((t) => String(t.id || '') === trackId);
      if (targetTrack) {
        const entityLower = portal.entityName.trim().toLowerCase();
        const artistLower = String(targetTrack.artist || '').trim().toLowerCase();
        const labelLower = String(targetTrack.labelName || '').trim().toLowerCase();
        const beatmakerLower = String(targetTrack.beatmakerName || '').trim().toLowerCase();
        let ownsTrack =
          artistLower === entityLower ||
          labelLower === entityLower ||
          beatmakerLower === entityLower;
        if (!ownsTrack && (portal.entityType === 'LABEL' || portal.entityType === 'RECORD_HOUSE')) {
          const roster = await listLabelRosterArtists(portal.id);
          ownsTrack = roster.some(
            (r) => r.artistName.trim().toLowerCase() === artistLower
          );
        }
        if (!ownsTrack) {
          res.status(403).json({
            status: 'error',
            code: 'TRACK_OWNERSHIP_REQUIRED',
            message: 'Vous ne pouvez modifier le statut clip/production que sur vos propres œuvres.',
          });
          return;
        }
      }
      const record = await updateTrackProductionStatus({
        trackId,
        videoStatus: req.body.videoStatus,
        openForVideoPitch: req.body.openForVideoPitch,
        openForMixOrMaster: req.body.openForMixOrMaster,
        productionNotes: req.body.productionNotes,
        portalId: claims.portalId,
      });
      res.status(200).json({ status: 'ok', productionStatus: record });
    }
  );

  app.get('/api/partner/network/directory', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const portal = await findPartnerPortalById(claims.portalId);
    if (!portal) {
      res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
      return;
    }
    if (!isCreativeServiceProType(portal.entityType) && !isPartnerProActive(portal)) {
      res.status(403).json({
        status: 'error',
        code: 'PRO_SUBSCRIPTION_REQUIRED',
        message:
          'L’accès au Réseau Pro DROP (réalisateurs, ingés son, studios, beatmakers) est réservé aux abonnés DROP Pro.',
      });
      return;
    }
    const directory = await listProDirectoryAndSpotlight(toPublicPartnerPortal(portal));
    res.status(200).json({ status: 'ok', ...directory });
  });

  app.get('/api/partner/network/catalog-radar', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const portal = await findPartnerPortalById(claims.portalId);
    const isProActive = portal ? isPartnerProActive(portal) : false;
    const radar = await buildCatalogOpportunityRadar(catalogCache, { isProActive });
    res.status(200).json({ status: 'ok', radar });
  });

  app.get('/api/partner/network/collaborations', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const collaborations = await listPortalCollaborations(claims.portalId);
    res.status(200).json({ status: 'ok', collaborations });
  });

  app.post(
    '/api/partner/network/collaborations/instant-open',
    requirePartnerAuth,
    validateBody(proInstantOpenCollabSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      if (!isPartnerProActive(portal)) {
        res.status(403).json({
          status: 'error',
          code: 'PRO_SUBSCRIPTION_REQUIRED',
          message:
            'L’ouverture d’une discussion directe dans le Réseau Pro est réservée aux abonnés DROP Pro.',
        });
        return;
      }
      const result = await openOrCreateDirectCollaboration({
        initiatorPortal: toPublicPartnerPortal(portal),
        targetPortalId: req.body.targetPortalId,
        trackId: req.body.trackId ?? null,
        trackTitle: req.body.trackTitle ?? null,
        serviceType: req.body.serviceType ?? null,
        sourceCampaignId: req.body.sourceCampaignId ?? null,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(result.created ? 201 : 200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/partner/network/collaborations',
    requirePartnerAuth,
    validateBody(proCollabCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      if (!isPartnerProActive(portal)) {
        res.status(403).json({
          status: 'error',
          code: 'PRO_SUBSCRIPTION_REQUIRED',
          message:
            'L’envoi direct de propositions de collaboration est réservé aux abonnés DROP Pro.',
        });
        return;
      }
      const result = await createProCollaborationProposal({
        initiatorPortal: toPublicPartnerPortal(portal),
        targetPortalId: req.body.targetPortalId,
        trackId: req.body.trackId ?? null,
        trackTitle: req.body.trackTitle ?? null,
        serviceType: req.body.serviceType,
        proposedBudgetFcfa: req.body.proposedBudgetFcfa,
        deadlineLabel: req.body.deadlineLabel,
        conditionsText: req.body.conditionsText,
        initialMessage: req.body.initialMessage,
        sourceCampaignId: req.body.sourceCampaignId ?? null,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/partner/network/collaborations/:collabId/messages',
    requirePartnerAuth,
    validateBody(proCollabMessageSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await sendProCollaborationMessage({
        collaborationId: String(req.params.collabId || ''),
        senderPortal: toPublicPartnerPortal(portal),
        body: req.body.body,
        offerAmountFcfa: req.body.offerAmountFcfa ?? null,
        actionType: req.body.actionType,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', message: result.message });
    }
  );

  app.post(
    '/api/partner/network/collaborations/:collabId/read',
    requirePartnerAuth,
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await markProCollaborationMessagesRead({
        collaborationId: String(req.params.collabId || ''),
        readerPortal: toPublicPartnerPortal(portal),
      });
      if (!result.ok) {
        res.status(404).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.patch(
    '/api/partner/network/collaborations/:collabId/status',
    requirePartnerAuth,
    validateBody(proCollabStatusSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await updateProCollaborationStatus({
        collaborationId: String(req.params.collabId || ''),
        actorPortal: toPublicPartnerPortal(portal),
        status: req.body.status,
        note: req.body.note,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', collaboration: result.collaboration });
    }
  );

  // --- Flux Temps Réel SSE (Zero-Reload Push Notifications & Messages) ---
  app.get('/api/partner/me/events', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const claims = verifyPartnerSessionToken(bearer || queryToken);
    if (!claims) {
      res.status(401).json({ status: 'error', message: 'Session partenaire invalide.' });
      return;
    }
    const livePortal = await findPartnerPortalById(claims.portalId);
    if (!livePortal || !livePortal.isActive) {
      res.status(403).json({
        status: 'error',
        code: 'PORTAL_SUSPENDED',
        message: 'Portail suspendu ou désactivé.',
      });
      return;
    }
    if (process.env.VERCEL) {
      res.status(200).json({
        status: 'ok',
        mode: 'POLLING_FALLBACK',
        message: 'Synchronisation temps réel adaptative active (Serverless).',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    writeEvent({
      type: 'CONNECTED',
      portalId: claims.portalId,
      title: 'Flux temps réel DROP connecté',
      timestampIso: new Date().toISOString(),
    });

    const unsubscribe = subscribePartnerLiveEvents(claims.portalId, (event) => {
      writeEvent(event as unknown as Record<string, unknown>);
    });

    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
      res.end();
    });
  });

  // --- Roster Multi-Artistes pour Labels & Maisons de Disque ---
  app.get('/api/partner/me/roster', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const artists = await listLabelRosterArtists(claims.portalId);
    res.status(200).json({ status: 'ok', artists });
  });

  app.post(
    '/api/partner/me/roster',
    requirePartnerAuth,
    validateBody(labelRosterCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await addLabelRosterArtist({
        labelPortalId: portal.id,
        labelName: portal.entityName,
        entityType: portal.entityType,
        artistName: req.body.artistName,
        stageBio: req.body.stageBio,
        royaltySplitPct: req.body.royaltySplitPct,
        contractStatus: req.body.contractStatus,
        notes: req.body.notes,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', artist: result.artist });
    }
  );

  app.delete('/api/partner/me/roster/:rosterArtistId', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const result = await removeLabelRosterArtist({
      labelPortalId: claims.portalId,
      labelName: claims.entityName,
      rosterArtistId: String(req.params.rosterArtistId || ''),
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok' });
  });

  // --- Coffre Contrats & Documents PDF Pro (Vérification Anti-Scripts + 3 Strikes -> Auto-Suspension) ---
  app.get('/api/partner/me/documents', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const [documents, strikes] = await Promise.all([
      listProPdfDocumentsForOwner(claims.portalId),
      listPortalSecurityStrikes(claims.portalId),
    ]);
    res.status(200).json({
      status: 'ok',
      documents,
      strikesCount: strikes.length,
      maxStrikes: 3,
    });
  });

  app.post(
    '/api/partner/me/documents/upload',
    requirePartnerAuth,
    uploadMulter.single('file'),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(403).json({
          status: 'error',
          code: 'PORTAL_SUSPENDED',
          message: 'Portail désactivé ou momentanément suspendu pour enquête sécurité.',
        });
        return;
      }
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ status: 'error', message: 'Fichier PDF requis.' });
        return;
      }
      const title = String(req.body?.title || '').trim();
      if (title.length < 2) {
        res.status(400).json({ status: 'error', message: 'Titre du document PDF requis (min 2 car.).' });
        return;
      }
      const rawKind = String(req.body?.documentKind || 'CONTRAT_EXPLOITATION').toUpperCase();
      const validKinds: ProPdfDocumentKind[] = [
        'CONTRAT_EXPLOITATION',
        'CONDITIONS_PRESTATION',
        'DEVIS_TARIFAIRE',
        'LICENCE_BEAT',
        'MANDAT_GESTION',
        'AUTRE_PRO',
      ];
      const documentKind: ProPdfDocumentKind = validKinds.includes(rawKind as ProPdfDocumentKind)
        ? (rawKind as ProPdfDocumentKind)
        : 'CONTRAT_EXPLOITATION';
      const visibility =
        String(req.body?.visibility || '') === 'SHARED_COLLAB_ONLY'
          ? 'SHARED_COLLAB_ONLY'
          : 'PRO_NETWORK_ONLY';

      const result = await uploadAndVerifyProPdfDocument({
        ownerPortalId: portal.id,
        ownerSlug: portal.slug,
        ownerName: portal.entityName,
        title,
        documentKind,
        summary: String(req.body?.summary || '').slice(0, 400),
        visibility,
        sharedWithPortalId: req.body?.sharedWithPortalId ? String(req.body.sharedWithPortalId) : null,
        pdfBuffer: file.buffer,
      });

      if (!result.ok) {
        const statusCode =
          result.code === 'PORTAL_SUSPENDED_FOR_INVESTIGATION'
            ? 403
            : result.code === 'PDF_MALICIOUS_SCRIPT_DETECTED'
              ? 422
              : 400;
        res.status(statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
          strikesCount: result.strikesCount,
          maxStrikes: result.maxStrikes,
          suspendedForInvestigation: result.suspendedForInvestigation,
          detectedThreats: result.detectedThreats,
        });
        return;
      }

      res.status(201).json({ status: 'ok', document: result.document });
    }
  );

  app.delete('/api/partner/me/documents/:documentId', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const result = await deleteProPdfDocument({
      ownerPortalId: claims.portalId,
      ownerName: claims.entityName,
      documentId: String(req.params.documentId || ''),
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/partner/network/profiles/:portalId/documents', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const viewer = await findPartnerPortalById(claims.portalId);
    const viewerIsPro = viewer ? isPartnerProActive(viewer) : false;
    const documents = await listProPdfDocumentsForProfile({
      targetPortalId: String(req.params.portalId || ''),
      viewerPortalId: claims.portalId,
      viewerIsPro,
    });
    res.status(200).json({ status: 'ok', documents, viewerIsPro });
  });

  app.get('/api/partner/network/documents/:documentId/download', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const viewer = await findPartnerPortalById(claims.portalId);
    const viewerIsPro = viewer ? isPartnerProActive(viewer) : false;
    const result = await readAuthorizedProPdfDocument({
      documentId: String(req.params.documentId || ''),
      viewerPortalId: claims.portalId,
      viewerIsPro,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({
        status: 'error',
        code: result.code,
        message: result.error,
      });
      return;
    }
    if (result.redirectUrl) {
      res.redirect(302, result.redirectUrl);
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${result.document.id}.pdf"`
    );
    res.status(200).send(result.buffer);
  });

  // --- Admin : Dossier Historique Dormant, Strikes Sécurité, Snapshots de Secours & Migration de Portail ---
  app.get(
    '/api/admin/partner-portals/:portalId/dossier',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      const portalId = String(req.params.portalId || '');
      const limit = Number(req.query.limit || 80);
      const offset = Number(req.query.offset || 0);
      const actionFilter = typeof req.query.action === 'string' ? req.query.action : '';
      const [dossier, strikes] = await Promise.all([
        readPortalDossierOnDemand({ portalId, limit, offset, actionFilter }),
        listPortalSecurityStrikes(portalId),
      ]);
      res.status(200).json({ status: 'ok', dossier, strikes });
    }
  );

  app.post(
    '/api/admin/partner-portals/:portalId/snapshot',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      const portalId = String(req.params.portalId || '');
      const adminName = req.authUser?.displayName || 'Admin DROP';
      const result = await createPortalRecoverySnapshot({ portalId, createdBy: adminName });
      if (!result.ok) {
        res.status(404).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', snapshot: result.snapshot });
    }
  );

  app.post(
    '/api/admin/partner-portals/:portalId/migrate-data',
    requireAuth,
    requireAdmin,
    validateBody(adminMigratePortalSchema),
    async (req, res) => {
      const sourcePortalId = String(req.params.portalId || '');
      const adminName = req.authUser?.displayName || 'Admin DROP';
      const result = await migratePortalDataToTargetPortal({
        sourcePortalId,
        targetPortalId: req.body.targetPortalId,
        adminName,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  // --- CGU & Mentions Légales Publiques d'un Professionnel (consultables par tout client/pro) ---
  app.get('/api/public/pro/:slug/legal', async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const doc = await getPublicProLegalDocumentBySlug(slug);
    if (!doc) {
      res.status(404).json({ status: 'error', message: 'Mentions légales professionnelles introuvables.' });
      return;
    }
    res.status(200).json({ status: 'ok', legal: doc });
  });

  // --- Avis Publics entre Professionnels (Fiabilité transparente + Droit de réponse) ---
  app.get('/api/partner/network/profiles/:portalId/reviews', requirePartnerAuth, async (req, res) => {
    const portalId = String(req.params.portalId || '').trim();
    const reviews = await listPublicReviewsForPortal(portalId, { includeHidden: false });
    res.status(200).json({ status: 'ok', reviews, summary: summarizeProReviews(reviews) });
  });

  app.post(
    '/api/partner/network/profiles/:portalId/reviews',
    requirePartnerAuth,
    validateBody(proPublicReviewUpsertSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await upsertProPublicReview({
        targetPortalId: String(req.params.portalId || '').trim(),
        reviewerPortal: toPublicPartnerPortal(portal),
        rating: req.body.rating,
        reliabilityTags: req.body.reliabilityTags,
        comment: req.body.comment,
        collaborationId: req.body.collaborationId ?? null,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', review: result.review, summary: result.summary });
    }
  );

  app.post(
    '/api/partner/network/reviews/:reviewId/reply',
    requirePartnerAuth,
    validateBody(proReviewOwnerReplySchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const result = await replyToProPublicReview({
        reviewId: String(req.params.reviewId || '').trim(),
        ownerPortalId: claims.portalId,
        replyText: req.body.replyText,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', review: result.review });
    }
  );

  // --- Profils Pro Consultables, Démos 30s Compressées & Signalements d'Abus ---
  app.get('/api/partner/network/profiles/:portalId', requirePartnerAuth, async (req, res) => {
    const portalId = String(req.params.portalId || '').trim();
    const result = await getConsultableProProfile(portalId);
    if (!result) {
      res.status(404).json({ status: 'error', message: 'Profil professionnel introuvable ou inactif.' });
      return;
    }
    res.status(200).json({ status: 'ok', ...result });
  });

  app.get('/api/partner/me/demos', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const portal = await findPartnerPortalById(claims.portalId);
    if (!portal || !portal.isActive) {
      res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
      return;
    }
    const demos = await listProDemosForPortal(portal.id, { includeHidden: false });
    const isProActive = isPartnerProActive(portal);
    res.status(200).json({
      status: 'ok',
      demos,
      quota: {
        isProActive,
        usedCount: demos.length,
        maxAllowed: isProActive ? PRO_PORTAL_MAX_DEMOS : FREE_PORTAL_MAX_DEMOS,
      },
    });
  });

  app.post(
    '/api/partner/me/demos/upload-media',
    requirePartnerAuth,
    uploadMulter.single('file'),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ status: 'error', message: 'Fichier démo requis.' });
        return;
      }
      const declaredKind = String(req.body?.mediaKind || '');
      const verified = verifyDemoBinarySignature(file.buffer, declaredKind);
      if (!verified) {
        res.status(400).json({
          status: 'error',
          message: 'Format démo invalide ou signature binaire refusée (SVG/HTML/JS interdits).',
        });
        return;
      }

      const maxBytes =
        verified.mediaKind === 'VIDEO'
          ? 5_500_000
          : verified.mediaKind === 'AUDIO'
            ? 4_000_000
            : 1_500_000;
      if (file.buffer.length > maxBytes) {
        res.status(413).json({
          status: 'error',
          message: `Fichier démo trop volumineux après compression (max ${Math.round(maxBytes / 1024 / 1024 * 10) / 10} Mo).`,
        });
        return;
      }

      const sb = getServerSupabase();
      if (sb && process.env.VITEST !== 'true') {
        try {
          const bucket = verified.mediaKind === 'IMAGE' ? 'cover_files' : 'pro_demos';
          const storagePath = `${claims.slug}/${verified.safeFilename}`;
          const { error: uploadErr } = await sb.storage
            .from(bucket)
            .upload(storagePath, file.buffer, {
              contentType: verified.mimeType,
              upsert: true,
            });
          if (!uploadErr) {
            const { data: pub } = sb.storage.from(bucket).getPublicUrl(storagePath);
            res.status(201).json({
              status: 'ok',
              url: pub.publicUrl,
              mediaKind: verified.mediaKind,
              mimeType: verified.mimeType,
              sizeBytes: file.buffer.length,
            });
            return;
          }
        } catch {
          // Fallback ci-dessous
        }
      }

      if (verified.mediaKind === 'IMAGE' && file.buffer.length <= 1_200_000) {
        const dataUrl = `data:${verified.mimeType};base64,${file.buffer.toString('base64')}`;
        res.status(201).json({
          status: 'ok',
          url: dataUrl,
          mediaKind: verified.mediaKind,
          mimeType: verified.mimeType,
          sizeBytes: file.buffer.length,
        });
        return;
      }

      const safeTarget = resolveSafeMediaPath(env.storageRoot, verified.safeFilename);
      if (!safeTarget.valid) {
        res.status(400).json({ status: 'error', message: safeTarget.error });
        return;
      }
      await fsPromises.mkdir(env.storageRoot, { recursive: true });
      await fsPromises.writeFile(safeTarget.filePath, file.buffer, { flag: 'wx' });
      res.status(201).json({
        status: 'ok',
        url: `/api/media/${encodeURIComponent(verified.safeFilename)}`,
        mediaKind: verified.mediaKind,
        mimeType: verified.mimeType,
        sizeBytes: file.buffer.length,
      });
    }
  );

  app.post(
    '/api/partner/me/demos',
    requirePartnerAuth,
    validateBody(proDemoCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await createProDemo({
        portalId: portal.id,
        isProActive: isPartnerProActive(portal),
        title: req.body.title,
        description: req.body.description,
        mediaKind: req.body.mediaKind,
        mediaUrl: req.body.mediaUrl,
        posterUrl: req.body.posterUrl ?? null,
        mimeType: req.body.mimeType,
        durationSeconds: req.body.durationSeconds,
        originalSizeBytes: req.body.originalSizeBytes,
        compressedSizeBytes: req.body.compressedSizeBytes,
        compressionCodec: req.body.compressionCodec,
        demoTag: req.body.demoTag,
        waveformPeaks: req.body.waveformPeaks,
      });
      if (!result.ok) {
        const statusCode = result.code === 'PRO_SUBSCRIPTION_REQUIRED' ? 403 : 400;
        res.status(statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }
      res.status(201).json({ status: 'ok', demo: result.demo });
    }
  );

  app.delete('/api/partner/me/demos/:demoId', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const result = await deleteProDemo({
      portalId: claims.portalId,
      demoId: String(req.params.demoId || ''),
    });
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok' });
  });

  app.post('/api/partner/network/demos/:demoId/play', requirePartnerAuth, async (req, res) => {
    const result = await recordProDemoPlay(String(req.params.demoId || ''));
    if (!result.ok) {
      res.status(404).json({ status: 'error', message: 'Démo introuvable.' });
      return;
    }
    res.status(200).json({ status: 'ok', playsCount: result.playsCount });
  });

  app.post(
    '/api/partner/network/reports',
    requirePartnerAuth,
    validateBody(proAbuseReportCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await submitProAbuseReport({
        reporterPortalId: portal.id,
        reporterName: portal.entityName,
        reportedPortalId: req.body.reportedPortalId,
        targetKind: req.body.targetKind,
        targetRefId: req.body.targetRefId ?? null,
        category: req.body.category,
        details: req.body.details,
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      recordSecurityAudit({
        actorId: portal.id,
        actorRole: 'ARTIST',
        action: 'PRO_ABUSE_REPORT_CREATED',
        targetResource: `${result.report.reportedPortalId}:${result.report.category}`,
        ip: req.ip,
        outcome: 'ALLOW',
      });
      res.status(201).json({
        status: 'ok',
        report: result.report,
        autoWatchlistTriggered: result.autoWatchlistTriggered,
      });
    }
  );

  app.get('/api/admin/pro-reports', requireAuth, requireAdmin, async (_req, res) => {
    const reports = await listProAbuseReportsForAdmin();
    res.status(200).json({ status: 'ok', reports });
  });

  app.patch(
    '/api/admin/pro-reports/:reportId',
    requireAuth,
    requireAdmin,
    validateBody(adminResolveProReportSchema),
    async (req, res) => {
      const reviewerName = req.authUser?.displayName || 'Admin DROP';
      const result = await resolveProAbuseReportByAdmin({
        reportId: String(req.params.reportId || ''),
        status: req.body.status,
        adminResolutionNote: req.body.adminResolutionNote,
        reviewerName,
        suspendReportedPortal: req.body.suspendReportedPortal,
        hideReportedDemo: req.body.hideReportedDemo,
      });
      if (!result.ok) {
        res.status(404).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', report: result.report });
    }
  );

  // --- Drop Match Pro : Souhaits de collaboration, Matchs Mutuels & Notifications automatiques ---
  app.get('/api/partner/network/matches', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const portal = await findPartnerPortalById(claims.portalId);
    if (!portal || !portal.isActive) {
      res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
      return;
    }
    const overview = await getCollaborationMatchOverview(toPublicPartnerPortal(portal));
    res.status(200).json({ status: 'ok', ...overview });
  });

  app.post(
    '/api/partner/network/matches',
    requirePartnerAuth,
    validateBody(proMatchWishCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await createCollaborationMatchWish({
        requesterPortal: toPublicPartnerPortal(portal),
        isProActive: isPartnerProActive(portal),
        targetPortalId: req.body.targetPortalId,
        targetName: req.body.targetName || '',
        projectScope: req.body.projectScope,
        trackId: req.body.trackId ?? null,
        trackTitle: req.body.trackTitle ?? null,
        desiredRole: req.body.desiredRole,
        customRoleLabel: req.body.customRoleLabel ?? null,
        visibilityMode: req.body.visibilityMode,
        intentNote: req.body.intentNote ?? null,
      });
      if (!result.ok) {
        const statusCode = result.code === 'PRO_SUBSCRIPTION_REQUIRED' ? 403 : 400;
        res.status(statusCode).json({
          status: 'error',
          code: result.code,
          message: result.error,
        });
        return;
      }
      res.status(201).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/partner/network/matches/:wishlistId/viewed',
    requirePartnerAuth,
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const result = await markMatchWishlistViewed({
        portalId: claims.portalId,
        wishlistId: String(req.params.wishlistId || ''),
      });
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/partner/network/matches/notifications/read',
    requirePartnerAuth,
    validateBody(proMatchMarkReadSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const result = await markMatchNotificationsRead({
        portalId: claims.portalId,
        notificationId: req.body.notificationId,
      });
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.delete('/api/partner/network/matches/:wishlistId', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const result = await archiveOrDeclineMatchWish({
      portalId: claims.portalId,
      wishlistId: String(req.params.wishlistId || ''),
    });
    if (!result.ok) {
      res.status(400).json({ status: 'error', message: result.error });
      return;
    }
    res.status(200).json({ status: 'ok', wishStatus: result.status });
  });

  app.post(
    '/api/partner/network/matches/:wishlistId/start-chat',
    requirePartnerAuth,
    validateBody(proMatchStartChatSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !portal.isActive) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const result = await startCollaborationChatFromMatch({
        actorPortal: toPublicPartnerPortal(portal),
        wishlistId: String(req.params.wishlistId || ''),
        openingMessage: req.body.openingMessage,
        proposedBudgetFcfa: req.body.proposedBudgetFcfa,
      });
      if (!result.ok) {
        const statusCode = result.code === 'PRO_SUBSCRIPTION_REQUIRED' ? 403 : 400;
        res.status(statusCode).json({ status: 'error', code: result.code, message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', ...result });
    }
  );

  app.get('/api/partner/network/ad-campaigns', requirePartnerAuth, async (req, res) => {
    const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
    const campaigns = await listProAdCampaigns({ portalId: claims.portalId });
    res.status(200).json({ status: 'ok', campaigns });
  });

  app.post(
    '/api/partner/me/logo',
    requirePartnerAuth,
    validateBody(partnerLogoUpdateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const result = await updatePartnerPortalLogo(claims.portalId, req.body.logoDataUrl);
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', portal: result.portal });
    }
  );

  app.post(
    '/api/partner/network/ad-campaigns',
    requirePartnerAuth,
    validateBody(proAdCampaignCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const portal = await findPartnerPortalById(claims.portalId);
      if (!portal || !isPartnerProActive(portal)) {
        res.status(403).json({
          status: 'error',
          code: 'PRO_SUBSCRIPTION_REQUIRED',
          message:
            'Les campagnes publicitaires recommandées auprès des artistes, pros et auditeurs sont réservées aux abonnés DROP Pro.',
        });
        return;
      }
      const campaign = await createProAdCampaign({
        portalId: claims.portalId,
        headline: req.body.headline,
        pitchDescription: req.body.pitchDescription,
        targetEntityTypes: req.body.targetEntityTypes,
        audienceScope: req.body.audienceScope,
        featuredRateFcfa: req.body.featuredRateFcfa,
        availabilityNote: req.body.availabilityNote,
        conditionsSummary: req.body.conditionsSummary,
        budgetFcfa: req.body.budgetFcfa,
        endsAtIso: req.body.endsAtIso ?? null,
      });
      res.status(201).json({ status: 'ok', campaign });
    }
  );

  // Publicités Pro actives diffusables côté auditeurs (LISTENERS_ONLY ou PRO_AND_LISTENERS)
  app.get('/api/ads/public-pro-campaigns', async (_req, res) => {
    const campaigns = await listPublicListenerProAdCampaigns();
    res.status(200).json({ status: 'ok', campaigns });
  });

  app.post(
    '/api/ads/public-pro-campaigns/:campaignId/event',
    validateBody(proAdCampaignEventSchema),
    async (req, res) => {
      await recordProAdCampaignMetric(String(req.params.campaignId || ''), req.body.metric);
      res.status(200).json({ status: 'ok' });
    }
  );

  app.patch(
    '/api/partner/network/ad-campaigns/:campaignId',
    requirePartnerAuth,
    validateBody(proAdCampaignPatchSchema),
    async (req, res) => {
      const claims = (req as Request & { partnerClaims?: PartnerTokenClaims }).partnerClaims!;
      const updated = await updateProAdCampaignStatus({
        campaignId: String(req.params.campaignId || ''),
        portalId: claims.portalId,
        status: req.body.status,
      });
      if (!updated) {
        res.status(404).json({ status: 'error', message: 'Campagne introuvable.' });
        return;
      }
      res.status(200).json({ status: 'ok', campaign: updated });
    }
  );

  app.post(
    '/api/partner/network/ad-campaigns/:campaignId/event',
    requirePartnerAuth,
    validateBody(proAdCampaignEventSchema),
    async (req, res) => {
      await recordProAdCampaignMetric(String(req.params.campaignId || ''), req.body.metric);
      res.status(200).json({ status: 'ok' });
    }
  );

  // ============================================================================
  // PORTAIL EXCLUSIF BUGADA (SUIVI DES MEMBRES, ŒUVRES, DROITS & BORDEREAUX)
  // STRICTEMENT ZÉRO EXPOSITION DES COMPTES / NOMS D'AUDITEURS
  // ============================================================================
  const requireBugadaAuth = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const claims = verifyBugadaSessionToken(bearer);
    if (!claims) {
      res.status(401).json({
        status: 'error',
        message: 'Session BUGADA expirée ou invalide. Veuillez vous reconnecter.',
      });
      return;
    }
    const account = await findBugadaAccountById(claims.accountId);
    if (!account || !account.isActive) {
      res.status(403).json({
        status: 'error',
        code: 'BUGADA_ACCOUNT_DISABLED',
        message: 'Ce compte inspecteur BUGADA a été désactivé ou révoqué.',
      });
      return;
    }
    (req as Request & { bugadaClaims?: BugadaTokenClaims }).bugadaClaims = claims;
    next();
  };

  app.post(
    '/api/bugada/login',
    authRateLimiter,
    validateBody(bugadaLoginSchema),
    async (req, res) => {
      const result = await authenticateBugadaPortal({
        accessCode: req.body.accessCode,
        password: req.body.password,
      });
      if (!result.ok) {
        res.status(401).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({
        status: 'ok',
        token: result.token,
        account: result.account,
      });
    }
  );

  app.get('/api/bugada/me/dashboard', requireBugadaAuth, async (req, res) => {
    const claims = (req as Request & { bugadaClaims?: BugadaTokenClaims }).bugadaClaims!;
    const dashboard = await buildBugadaDashboardPayload(catalogCache, {
      officerName: claims.officerName,
      officerRole: claims.officerRole,
      accessCode: claims.accessCode,
    });
    res.status(200).json({ status: 'ok', dashboard });
  });

  app.post(
    '/api/bugada/me/members',
    requireBugadaAuth,
    validateBody(bugadaMemberCreateSchema),
    async (req, res) => {
      const member = await upsertBugadaMember(req.body);
      res.status(201).json({ status: 'ok', member });
    }
  );

  app.post(
    '/api/bugada/me/statements',
    requireBugadaAuth,
    validateBody(bugadaStatementCreateSchema),
    async (req, res) => {
      const claims = (req as Request & { bugadaClaims?: BugadaTokenClaims }).bugadaClaims!;
      const dash = await buildBugadaDashboardPayload(catalogCache, {
        officerName: claims.officerName,
        officerRole: claims.officerRole,
        accessCode: claims.accessCode,
      });
      const statement = await createBugadaStatement({
        periodLabel: req.body.periodLabel,
        organicStreamsCount: dash.executiveKpis.organicPlaysAllTime,
        sponsoredStreamsExcluded: dash.executiveKpis.sponsoredPlaysExcludedAllTime,
        createdBy: `BUGADA (${claims.officerName})`,
      });
      res.status(201).json({ status: 'ok', statement });
    }
  );

  app.post(
    '/api/bugada/me/statements/:statementId/certify',
    requireBugadaAuth,
    async (req, res) => {
      const claims = (req as Request & { bugadaClaims?: BugadaTokenClaims }).bugadaClaims!;
      const updated = await certifyBugadaStatement({
        statementId: String(req.params.statementId || ''),
        officerName: claims.officerName,
      });
      if (!updated) {
        res.status(404).json({ status: 'error', message: 'Bordereau introuvable.' });
        return;
      }
      res.status(200).json({ status: 'ok', statement: updated });
    }
  );

  app.post(
    '/api/bugada/me/liaison',
    requireBugadaAuth,
    validateBody(bugadaLiaisonMessageSchema),
    async (req, res) => {
      const claims = (req as Request & { bugadaClaims?: BugadaTokenClaims }).bugadaClaims!;
      const message = await postBugadaLiaisonMessage({
        senderRole: 'BUGADA',
        senderName: `${claims.officerName} (${claims.officerRole})`,
        subject: req.body.subject,
        body: req.body.body,
      });
      res.status(201).json({ status: 'ok', message });
    }
  );

  // --- Routes Admin pour provisionner les accès BUGADA et répondre à la liaison BUGADA ---
  app.get('/api/admin/bugada/accounts', requireAuth, requireAdmin, async (_req, res) => {
    const accounts = await listBugadaAccountsForAdmin();
    res.status(200).json({ status: 'ok', accounts });
  });

  app.post(
    '/api/admin/bugada/accounts',
    requireAuth,
    requireAdmin,
    validateBody(adminCreateBugadaAccountSchema),
    async (req, res) => {
      const result = await createBugadaAccountByAdmin(req.body);
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(201).json({ status: 'ok', account: result.account });
    }
  );

  app.post(
    '/api/admin/bugada/accounts/:accountId/rotate-password',
    requireAuth,
    requireAdmin,
    validateBody(bugadaRotatePasswordSchema),
    async (req, res) => {
      const ok = await rotateBugadaPasswordByAdmin(
        String(req.params.accountId || ''),
        req.body.newPassword
      );
      if (!ok) {
        res.status(404).json({ status: 'error', message: 'Compte BUGADA introuvable.' });
        return;
      }
      res.status(200).json({ status: 'ok' });
    }
  );

  app.get('/api/admin/bugada/liaison', requireAuth, requireAdmin, async (_req, res) => {
    const messages = await listBugadaLiaisonMessages();
    res.status(200).json({ status: 'ok', messages });
  });

  app.post(
    '/api/admin/bugada/liaison',
    requireAuth,
    requireAdmin,
    validateBody(bugadaLiaisonMessageSchema),
    async (req, res) => {
      const message = await postBugadaLiaisonMessage({
        senderRole: 'DROP_ADMIN',
        senderName: req.authUser!.displayName || 'Direction DROP',
        subject: req.body.subject,
        body: req.body.body,
      });
      res.status(201).json({ status: 'ok', message });
    }
  );

  // --- Routes Admin pour gérer les Portails Artistes/Labels, Valider les œuvres & Répondre au Chat ---
  app.get('/api/admin/partner-portals', requireAuth, requireAdmin, async (_req, res) => {
    const portals = await listAllPartnerPortalsForAdmin();
    res.status(200).json({ status: 'ok', portals });
  });

  app.post(
    '/api/admin/partner-portals',
    requireAuth,
    requireAdmin,
    validateBody(adminCreatePartnerPortalSchema),
    async (req, res) => {
      const result = await createPartnerPortalByAdmin({
        entityName: req.body.entityName,
        entityType: req.body.entityType,
        slug: req.body.slug,
        password: req.body.password,
        logoDataUrl: req.body.logoDataUrl ?? null,
        contactEmail: req.body.contactEmail || undefined,
        contactPhone: req.body.contactPhone || undefined,
        royaltySplitPct: req.body.royaltySplitPct,
        professionSpecialty: req.body.professionSpecialty,
        city: req.body.city,
        minRateFcfa: req.body.minRateFcfa,
        maxRateFcfa: req.body.maxRateFcfa,
        proPlanTier: req.body.proPlanTier,
        adminId: req.authUser!.id,
      });
      if (!result.ok) {
        res.status(409).json({ status: 'error', message: result.error });
        return;
      }
      recordSecurityAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'ADMIN_PARTNER_PORTAL_CREATE',
        targetResource: result.portal.slug,
        ip: req.ip,
        outcome: 'ALLOW',
      });
      res.status(201).json({ status: 'ok', portal: result.portal });
    }
  );

  app.post(
    '/api/admin/partner-portals/:portalId/logo',
    requireAuth,
    requireAdmin,
    validateBody(partnerLogoUpdateSchema),
    async (req, res) => {
      const result = await updatePartnerPortalLogo(
        String(req.params.portalId || ''),
        req.body.logoDataUrl
      );
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', portal: result.portal });
    }
  );

  app.get('/api/admin/partner-password-resets', requireAuth, requireAdmin, async (_req, res) => {
    const requests = await listPartnerPasswordResetRequests();
    res.status(200).json({ status: 'ok', requests });
  });

  app.post(
    '/api/admin/partner-password-resets/:requestId/resolve',
    requireAuth,
    requireAdmin,
    validateBody(adminResolvePasswordResetSchema),
    async (req, res) => {
      const result = await resolvePartnerPasswordResetRequest({
        requestId: String(req.params.requestId || ''),
        adminId: req.authUser!.id,
        status: req.body.status,
        newPassword: req.body.newPassword,
        adminNote: req.body.adminNote,
      });
      if (!result.ok) {
        res.status(404).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', request: result.request });
    }
  );

  app.patch(
    '/api/admin/partner-portals/:portalId',
    requireAuth,
    requireAdmin,
    validateBody(adminUpdatePartnerPortalSchema),
    async (req, res) => {
      const updated = await updatePartnerPortalByAdmin(
        String(req.params.portalId || ''),
        req.body
      );
      if (!updated) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      res.status(200).json({ status: 'ok', portal: updated });
    }
  );

  app.get('/api/admin/partner-submissions', requireAuth, requireAdmin, async (_req, res) => {
    const submissions = await listPartnerSubmissions();
    res.status(200).json({ status: 'ok', submissions });
  });

  app.post(
    '/api/admin/partner-submissions/:submissionId/review',
    requireAuth,
    requireAdmin,
    validateBody(adminReviewSubmissionSchema),
    async (req, res) => {
      const result = await reviewPartnerSubmissionByAdmin({
        submissionId: String(req.params.submissionId || ''),
        adminId: req.authUser!.id,
        decision: req.body.decision,
        reviewNote: req.body.reviewNote,
        publishedTrackId: req.body.publishedTrackId,
        masterAudioUrl: req.body.masterAudioUrl,
        audioVariants: req.body.audioVariants,
        onPublishToCatalog: async (publishedTrack) => {
          const albIdx = catalogCache.findIndex(
            (a) => a.artist.toLowerCase() === publishedTrack.artist.toLowerCase()
          );
          if (albIdx >= 0) {
            catalogCache[albIdx].tracks.unshift(publishedTrack);
          } else {
            catalogCache.unshift({
              id: `alb-${publishedTrack.id}`,
              artist: publishedTrack.artist,
              albumTitle: publishedTrack.album || `${publishedTrack.artist} — Studio`,
              category: publishedTrack.category || 'Ntcham',
              year: String(new Date().getFullYear()),
              tracks: [publishedTrack],
            });
          }
          catalogVersion += 1;
          if (process.env.VITEST !== 'true') {
            await upsertTrackToSupabase(publishedTrack).catch(() => {});
          }
        },
      });
      if (!result.ok) {
        res.status(404).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({ status: 'ok', submission: result.submission });
    }
  );

  app.get(
    '/api/admin/partner-portals/:portalId/messages',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      const messages = await listPartnerMessages(String(req.params.portalId || ''));
      res.status(200).json({ status: 'ok', messages });
    }
  );

  app.post(
    '/api/admin/partner-portals/:portalId/messages',
    requireAuth,
    requireAdmin,
    validateBody(partnerMessageSchema),
    async (req, res) => {
      const portalId = String(req.params.portalId || '');
      const portal = await findPartnerPortalById(portalId);
      if (!portal) {
        res.status(404).json({ status: 'error', message: 'Portail introuvable.' });
        return;
      }
      const message = await sendPartnerSupportMessage({
        portalId,
        senderRole: 'ADMIN',
        senderName: req.authUser!.displayName || 'Équipe Admin DROP',
        category: req.body.category,
        messageText: req.body.messageText,
      });
      publishPartnerLiveEvent(portalId, {
        type: 'ADMIN_MESSAGE',
        title: `Nouveau message de ${message.senderName}`,
        preview: message.messageText.slice(0, 120),
        refId: message.id,
      });
      await appendPortalDossierEvent({
        portalId,
        portalName: portal.entityName,
        actorRole: 'ADMIN',
        actionCode: 'ADMIN_SUPPORT_MESSAGE',
        summary: `Réponse Admin DROP envoyée (${req.body.category}).`,
        metadata: { messageId: message.id },
      });
      res.status(201).json({ status: 'ok', message });
    }
  );

  // ============================================================================
  // SUPERVISION 24/7 CONNEXIONS / DÉCONNEXIONS UTILISATEURS & RÉCOMPENSES
  // ============================================================================

  app.post(
    '/api/sessions/connect',
    requireAuth,
    validateBody(sessionConnectSchema),
    async (req, res) => {
      const session = await recordSessionConnect({
        sessionId: req.body.sessionId,
        userId: req.authUser!.id,
        userEmail: req.authUser!.email,
        userName: req.authUser!.displayName,
        deviceId: req.body.deviceId,
        deviceLabel: req.body.deviceLabel,
        deviceType: req.body.deviceType,
        osName: req.body.osName,
        browserName: req.body.browserName,
        networkType: req.body.networkType ?? null,
        appVersion: req.body.appVersion ?? null,
        rawIp: (req.headers['x-forwarded-for'] as string | undefined) || req.ip,
        vercelCity: req.headers['x-vercel-ip-city'] as string | undefined,
        vercelCountry: req.headers['x-vercel-ip-country'] as string | undefined,
      });
      const isPrem =
        req.authUser!.role === 'ADMIN' || getUserEffectivePlanId(req.authUser!.id) !== 'FREE';
      const presencePoints = await awardDropPointsForAction({
        userId: req.authUser!.id,
        actionCode: 'DAILY_PRESENCE',
        targetId: new Date().toISOString().slice(0, 10),
        isPremiumSubscriber: isPrem,
      }).catch(() => null);
      await recordUserActivityEvents({
        userId: req.authUser!.id,
        userEmail: req.authUser!.email ?? null,
        userName: req.authUser!.displayName ?? null,
        events: [
          {
            sessionId: session.id,
            category: 'AUTH',
            eventType: 'SESSION_CONNECT',
            label: `Connexion sur ${session.deviceLabel} (${session.browserName})`,
            screenName: 'Session',
            targetId: session.deviceId,
            targetLabel: session.geoLabel,
            deviceLabel: session.deviceLabel,
            metadata: {
              os: session.osName,
              network: session.networkType || 'web',
              ipMasked: session.ipMasked,
            },
          },
        ],
      });
      res.status(200).json({
        status: 'ok',
        session,
        pointsAdded: (presencePoints?.pointsAdded ?? 0) + (presencePoints?.bonusPointsAdded ?? 0),
      });
    }
  );

  app.post(
    '/api/sessions/heartbeat',
    requireAuth,
    validateBody(sessionHeartbeatSchema),
    async (req, res) => {
      const session = await recordAuditSessionHeartbeat({
        sessionId: req.body.sessionId,
        userId: req.authUser!.id,
        tracksPlayedDelta: req.body.tracksPlayedDelta,
        videosWatchedDelta: req.body.videosWatchedDelta,
        offlineSyncDelta: req.body.offlineSyncDelta,
        networkType: req.body.networkType ?? null,
      });
      if (typeof req.body.isPlaying === 'boolean') {
        const rawCity = req.headers['x-vercel-ip-city'] as string | undefined;
        const rawCountry = req.headers['x-vercel-ip-country'] as string | undefined;
        await recordRealtimeListeningPulse({
          sessionId: req.body.sessionId,
          trackId: req.body.currentTrackId ?? null,
          trackTitle: req.body.currentTrackTitle ?? null,
          artistName: req.body.currentArtistName ?? null,
          isPlaying: req.body.isPlaying,
          audioQuality: req.body.audioQuality ?? null,
          deviceType: req.body.deviceType ?? session?.deviceType ?? 'MOBILE',
          cityLabel: rawCity ? decodeURIComponent(rawCity) : 'Libreville',
          countryCode: rawCountry || 'GA',
          isSponsored: Boolean(req.body.isSponsored),
        });
      }
      res.status(200).json({ status: 'ok', session });
    }
  );

  app.post(
    '/api/sessions/disconnect',
    optionalAuth,
    validateBody(sessionDisconnectSchema),
    async (req, res) => {
      clearRealtimeListeningPulse(req.body.sessionId);
      const disconnectedUserId = req.authUser?.id ?? req.body.userId;
      await recordSessionDisconnect({
        sessionId: req.body.sessionId,
        userId: disconnectedUserId,
        reason: req.body.reason || 'LOGOUT',
      });
      if (disconnectedUserId) {
        await recordUserActivityEvents({
          userId: disconnectedUserId,
          userEmail: req.authUser?.email ?? null,
          userName: req.authUser?.displayName ?? null,
          events: [
            {
              sessionId: req.body.sessionId,
              category: 'AUTH',
              eventType: 'SESSION_DISCONNECT',
              label: `Déconnexion (${req.body.reason || 'LOGOUT'})`,
              screenName: 'Session',
              metadata: { reason: req.body.reason || 'LOGOUT' },
            },
          ],
        });
      }
      res.status(200).json({ status: 'ok' });
    }
  );

  app.get('/api/admin/sessions/audit', requireAuth, requireAdmin, async (req, res) => {
    const userId = typeof req.query.userId === 'string' && req.query.userId.trim() ? req.query.userId.trim() : undefined;
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(500, Math.floor(rawLimit)) : 200;
    const overview = await getAdminSessionAudit24x7Overview({ userId, limit });
    res.status(200).json({ status: 'ok', overview });
  });

  app.post('/api/activity/events', requireAuth, async (req, res) => {
    const rawEvents = Array.isArray(req.body?.events)
      ? req.body.events
      : req.body?.event
        ? [req.body.event]
        : [];
    if (rawEvents.length === 0) {
      res.status(400).json({ error: 'EMPTY_EVENTS', message: 'Aucun événement fourni.' });
      return;
    }
    const sanitized = rawEvents
      .filter((e: unknown): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
      .slice(0, 30)
      .map((e: Record<string, unknown>) => ({
        sessionId: typeof e.sessionId === 'string' ? e.sessionId : null,
        category: (typeof e.category === 'string' ? e.category.toUpperCase() : 'NAVIGATION') as ActivityEventCategory,
        eventType: typeof e.eventType === 'string' ? e.eventType : 'APP_EVENT',
        label: typeof e.label === 'string' ? e.label : 'Activité',
        screenName: typeof e.screenName === 'string' ? e.screenName : null,
        targetId: typeof e.targetId === 'string' ? e.targetId : null,
        targetLabel: typeof e.targetLabel === 'string' ? e.targetLabel : null,
        deviceLabel: typeof e.deviceLabel === 'string' ? e.deviceLabel : null,
        metadata: e.metadata && typeof e.metadata === 'object' ? (e.metadata as Record<string, unknown>) : undefined,
        createdAtIso: typeof e.createdAtIso === 'string' ? e.createdAtIso : undefined,
      }));
    const saved = await recordUserActivityEvents({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email ?? null,
      userName: req.authUser!.displayName ?? null,
      events: sanitized,
    });
    res.status(201).json({ status: 'ok', savedCount: saved.length });
  });

  app.get('/api/admin/users/:userId/activity-history', requireAuth, requireAdmin, async (req, res) => {
    const userId = String(req.params.userId || '').trim();
    if (!userId) {
      res.status(400).json({ error: 'MISSING_USER_ID', message: 'Identifiant utilisateur requis.' });
      return;
    }
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(2000, Math.floor(rawLimit)) : 500;
    const dossier = await getAdminUserFullActivityHistory(userId, { limit });
    res.status(200).json({ status: 'ok', dossier });
  });

  // ============================================================================
  // MOTEUR OFFICIEL DE POINTS D'UTILISATION DROP & AVANTAGES CONCRETS
  // ============================================================================

  app.get('/api/points/me', requireAuth, async (req, res) => {
    const isPrem =
      req.authUser!.role === 'ADMIN' || getUserEffectivePlanId(req.authUser!.id) !== 'FREE';
    const snapshot = await getUserDropPointsSnapshot({
      userId: req.authUser!.id,
      isPremiumSubscriber: isPrem,
    });
    res.status(200).json({ status: 'ok', snapshot });
  });

  app.post(
    '/api/points/earn',
    requireAuth,
    validateBody(dropPointsEarnSchema),
    async (req, res) => {
      const isPrem =
        req.authUser!.role === 'ADMIN' || getUserEffectivePlanId(req.authUser!.id) !== 'FREE';
      const result = await awardDropPointsForAction({
        userId: req.authUser!.id,
        actionCode: req.body.actionCode as DropPointsActionCode,
        targetId: req.body.targetId ?? null,
        detailLabel: req.body.detailLabel,
        listenSeconds: req.body.listenSeconds,
        commentLength: req.body.commentLength,
        isPremiumSubscriber: isPrem,
      });
      if (req.body.actionCode === 'TRACK_FULL_LISTEN' && req.body.targetId) {
        const matchedTrack = catalogCache
          .flatMap((a) => a.tracks || [])
          .find((t) => t.id === req.body.targetId);
        if (matchedTrack) {
          const rawCity = req.headers['x-vercel-ip-city'] as string | undefined;
          const rawCountry = req.headers['x-vercel-ip-country'] as string | undefined;
          await recordAnonymizedStreamEvent({
            trackId: matchedTrack.id,
            artistName: matchedTrack.artist,
            listenedSeconds: Math.max(30, req.body.listenSeconds ?? 35),
            trackDurationSeconds: matchedTrack.duration || 180,
            isSponsored: Boolean(matchedTrack.sponsoredCampaign),
            cityLabel: rawCity ? decodeURIComponent(rawCity) : 'Libreville',
            countryCode: rawCountry || 'GA',
          });
        }
      }
      res.status(200).json({ status: 'ok', ...result });
    }
  );

  app.post(
    '/api/points/redeem',
    requireAuth,
    validateBody(dropPointsRedeemSchema),
    async (req, res) => {
      const isPrem =
        req.authUser!.role === 'ADMIN' || getUserEffectivePlanId(req.authUser!.id) !== 'FREE';
      const result = await redeemDropPointsForBenefit({
        userId: req.authUser!.id,
        benefitId: req.body.benefitId as DropPointsBenefitId,
        isPremiumSubscriber: isPrem,
        onGrantSubscriptionPass: async (planId, durationDays) => {
          await adminGrantBetaSubscriptionAtomic({
            userId: req.authUser!.id,
            planId,
            durationDays,
          });
        },
      });
      if (!result.ok) {
        res.status(400).json({ status: 'error', message: result.error });
        return;
      }
      res.status(200).json({
        status: 'ok',
        benefit: result.benefit,
        voucherCode: result.voucherCode,
        message: result.message,
        snapshot: result.snapshot,
      });
    }
  );

  app.get('/api/admin/points/user/:userId', requireAuth, requireAdmin, async (req, res) => {
    const targetUserId = String(req.params.userId || '');
    if (!targetUserId) {
      res.status(400).json({ status: 'error', message: 'Identifiant utilisateur requis.' });
      return;
    }
    const isPrem = getUserEffectivePlanId(targetUserId) !== 'FREE';
    const snapshot = await getUserDropPointsSnapshot({
      userId: targetUserId,
      isPremiumSubscriber: isPrem,
    });
    res.status(200).json({ status: 'ok', snapshot });
  });

  // Toute route /api/* inconnue renvoie un 404 JSON propre (jamais index.html !)
  app.use('/api', (_req, res) => {
    res.status(404).json({ status: 'error', code: 'API_NOT_FOUND', message: 'Endpoint introuvable.' });
  });

  // Gestionnaire d'erreurs global sécurisé (zéro stack trace exposée en production)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const statusCode =
      typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
        ? err.status
        : err instanceof Error && err.message.includes('CORS')
          ? 403
          : 500;
    const requestId = (req as Request & { requestId?: string }).requestId;
    recordSecurityAudit({
      actorId: req.authUser?.id ?? null,
      action: 'UNHANDLED_API_ERROR',
      targetResource: req.path,
      ip: req.ip,
      outcome: 'ERROR',
      metadata: { statusCode, requestId },
    });
    emitStructuredLog({
      level: statusCode >= 500 ? 'error' : 'warn',
      event: 'unhandled_api_error',
      requestId,
      method: req.method,
      path: req.path,
      statusCode,
      actorId: req.authUser?.id,
      message: err instanceof Error ? err.message : 'Erreur interne.',
    });
    if (statusCode >= 500) {
      enqueueCriticalServerlessWrite(
        'observability.api_500_sentry',
        reportErrorToSentryIfConfigured({
          message: err instanceof Error ? err.message : 'Unhandled API 500 error',
          stack: err instanceof Error ? err.stack : undefined,
          requestId,
          path: req.path,
          statusCode,
        })
      );
    }
    res.status(statusCode).json({
      status: 'error',
      requestId,
      message:
        statusCode === 403
          ? 'Accès refusé.'
          : statusCode === 413
            ? 'Charge utile trop volumineuse.'
            : env.isProduction
              ? 'Une erreur interne est survenue.'
              : err instanceof Error
                ? err.message
                : 'Erreur interne.',
    });
  });

  return app;
}
