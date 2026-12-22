import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import request from 'supertest';
import { createDropApiApp } from '../server/app';
import { signServerSessionToken } from '../server/middleware/auth';
import { resetSocialFeedServerForTests } from '../server/services/socialFeedServer.service';
import { resetAdminModerationEngineForTests } from '../server/services/adminModerationEngine.service';
import { AdminSidebar } from '../src/features/backoffice/components/layout/AdminSidebar';
import { OverviewAlertsIncidentCenter } from '../src/features/backoffice/components/overview/OverviewAlertsIncidentCenter';
import { OverviewMicroservicesHealthBar } from '../src/features/backoffice/components/overview/OverviewMicroservicesHealthBar';
import { ModerationInspectionModal } from '../src/features/backoffice/components/spaces/moderation/ModerationInspectionModal';
import { CensoredSafeText } from '../src/shared/ui/CensoredSafeText';
import { sanitizeAndCensorContent } from '../src/shared/security/contentSanitizerAndCensor';
import { FeedInlineComposer } from '../src/features/social-feed/components/FeedInlineComposer';
import type { AdminInboxCountsState } from '../src/features/backoffice/hooks/useAdminInboxCounts';

describe('Admin Command Center — Modération avancée, Auto-règles, Pastilles dynamiques & Zéro métrique fictive', () => {
  it('1. Signalement Fil -> inbox-counts temps réel -> auto-masquage au seuil -> blocage mot-clé -> résolution groupée (bulk)', async () => {
    resetSocialFeedServerForTests();
    resetAdminModerationEngineForTests();
    const app = createDropApiApp();

    const authorToken = signServerSessionToken({
      id: 'usr-mod-author',
      email: 'author@drop.ga',
      displayName: 'Auteur Test',
      role: 'LISTENER',
    });
    const reporter1Token = signServerSessionToken({
      id: 'usr-mod-rep1',
      email: 'rep1@drop.ga',
      displayName: 'Signaleur 1',
      role: 'LISTENER',
    });
    const reporter2Token = signServerSessionToken({
      id: 'usr-mod-rep2',
      email: 'rep2@drop.ga',
      displayName: 'Signaleur 2',
      role: 'LISTENER',
    });
    const adminToken = signServerSessionToken({
      id: 'usr-mod-admin',
      email: 'admin@drop.ga',
      displayName: 'Super Admin',
      role: 'ADMIN',
    });

    // 1) L'admin configure le seuil d'auto-masquage à 2 signalements distincts et ajoute un mot interdit
    const rulesRes = await request(app)
      .put('/api/admin/moderation/rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        autoHideReportThreshold: 2,
        autoSuspendStrikesThreshold: 3,
        blockedKeywords: ['arnaque_vip'],
        blockExternalLinks: false,
        zeroToleranceMode: false,
      });
    expect(rulesRes.status).toBe(200);
    expect(rulesRes.body.rules.autoHideReportThreshold).toBe(2);

    // 2) Un post contenant le mot interdit est automatiquement bloqué
    const blockedPostRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        post: {
          archetype: 'TRACK_VINYL',
          caption: 'Rejoignez notre arnaque_vip ici',
          target: { kind: 'TRACK', trackId: 'tr-1', title: 'Tcham 4', entityName: 'Khavap Mawa' },
        },
      });
    expect(blockedPostRes.status).toBe(400);

    // 3) Un post légitime passe et est visible publiquement
    const createRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        post: {
          archetype: 'VIDEO_REACTION',
          caption: 'Réaction 1080x1080 en direct',
          target: { kind: 'TRACK', trackId: 'tr-1', title: 'Tcham 4', entityName: 'Khavap Mawa' },
        },
      });
    expect(createRes.status).toBe(201);
    const postId = createRes.body.post.id as string;

    // 4) 1er signalement -> incrémente la pastille 01_MODERATION dans /api/admin/inbox-counts
    const rep1 = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/report`)
      .set('Authorization', `Bearer ${reporter1Token}`)
      .send({ reasonId: 'SPAM' });
    expect(rep1.status).toBe(201);
    const reportId1 = rep1.body.report.id as string;

    const inbox1 = await request(app)
      .get('/api/admin/inbox-counts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inbox1.status).toBe(200);
    expect(inbox1.body.breakdown.openFeedReports).toBe(1);
    expect(inbox1.body.bySpace['01_MODERATION']).toBeGreaterThanOrEqual(1);

    // 5) 2e signalement distinct -> déclenche l'auto-masquage (seuil = 2)
    const rep2 = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/report`)
      .set('Authorization', `Bearer ${reporter2Token}`)
      .send({ reasonId: 'HARASSMENT' });
    expect(rep2.status).toBe(201);
    const reportId2 = rep2.body.report.id as string;

    // Le post masqué n'apparaît plus dans le Fil public
    const publicFeed = await request(app).get('/api/feed/posts');
    expect(publicFeed.status).toBe(200);
    expect(publicFeed.body.posts.some((p: { id: string }) => p.id === postId)).toBe(false);

    // L'admin voit les 2 signalements enrichis avec postSnapshot
    const adminReports = await request(app)
      .get('/api/admin/feed/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminReports.status).toBe(200);
    expect(adminReports.body.reports.length).toBe(2);
    expect(adminReports.body.reports[0].postSnapshot?.hiddenByModeration).toBe(true);

    // 6) Traitement groupé (bulk) -> supprime le post et ferme tous les signalements ouverts
    const bulkRes = await request(app)
      .post('/api/admin/feed/reports/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        reportIds: [reportId1, reportId2],
        decision: 'POST_REMOVED',
        adminNote: 'Retrait groupé test',
      });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.processed).toBe(2);
    expect(bulkRes.body.decision).toBe('POST_REMOVED');

    const inboxAfterBulk = await request(app)
      .get('/api/admin/inbox-counts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inboxAfterBulk.status).toBe(200);
    expect(inboxAfterBulk.body.breakdown.openFeedReports).toBe(0);

    // Historique de modération tracé (auto-masquage + actions manuelles)
    const decisionsRes = await request(app)
      .get('/api/admin/moderation/decisions')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(decisionsRes.status).toBe(200);
    expect(decisionsRes.body.decisions.length).toBeGreaterThanOrEqual(2);
  });

  it('2. Signalement de commentaire Fil -> compteur inbox -> suppression modération', async () => {
    resetSocialFeedServerForTests();
    resetAdminModerationEngineForTests();
    const app = createDropApiApp();

    const authorToken = signServerSessionToken({
      id: 'usr-cmt-author',
      email: 'author2@drop.ga',
      displayName: 'Auteur 2',
      role: 'LISTENER',
    });
    const commenterToken = signServerSessionToken({
      id: 'usr-cmt-bad',
      email: 'bad@drop.ga',
      displayName: 'Commentateur',
      role: 'LISTENER',
    });
    const adminToken = signServerSessionToken({
      id: 'usr-cmt-admin',
      email: 'admin@drop.ga',
      displayName: 'Admin',
      role: 'ADMIN',
    });

    const postRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        post: {
          archetype: 'TRACK_VINYL',
          caption: 'Nouveau son dispo',
          target: { kind: 'TRACK', trackId: 'tr-1', title: 'Tcham 4', entityName: 'Khavap Mawa' },
        },
      });
    const postId = postRes.body.post.id as string;

    const cmtRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/react`)
      .set('Authorization', `Bearer ${commenterToken}`)
      .send({ action: 'COMMENT', body: 'Commentaire abusif test' });
    expect(cmtRes.status).toBe(200);
    const commentId = cmtRes.body.post.comments[0].id as string;

    const repRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/report`)
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ reasonId: 'HATE_SPEECH' });
    expect(repRes.status).toBe(201);
    const reportId = repRes.body.report.id as string;

    const inboxBefore = await request(app)
      .get('/api/admin/inbox-counts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inboxBefore.body.breakdown.openCommentReports).toBe(1);

    const resolveRes = await request(app)
      .patch(`/api/admin/feed/comment-reports/${encodeURIComponent(reportId)}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'REMOVE_COMMENT', adminNote: 'Hors charte' });
    expect(resolveRes.status).toBe(200);

    const inboxAfter = await request(app)
      .get('/api/admin/inbox-counts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inboxAfter.body.breakdown.openCommentReports).toBe(0);
  });

  it('3. AdminSidebar affiche les pastilles dynamiques exactes par espace et masque les compteurs à 0', () => {
    render(
      <AdminSidebar
        currentSpaceId="00_OVERVIEW"
        onSelectSpace={vi.fn()}
        isRealtimeConnected={true}
        isCollapsed={false}
        onToggleCollapse={vi.fn()}
        totalPending={7}
        inboxCountsBySpace={{
          '00_OVERVIEW': 7,
          '01_MODERATION': 4,
          '01_CATALOGUE': 0,
          '02_STUDIO': 0,
          '03_LISTENERS': 1,
          '04_PARTNERS': 2,
          '05_FINANCE': 0,
          '06_ADS': 0,
          '07_INFRASTRUCTURE': 0,
          '08_SECURITY': 0,
        }}
        inboxTooltipsBySpace={{
          '01_MODERATION': '4 signalement(s) Fil',
          '04_PARTNERS': '2 soumission(s) en attente',
        }}
      />
    );

    expect(screen.getByTestId('admin-sidebar-total-pending')).toHaveTextContent('7');
    expect(screen.getByTestId('admin-badge-01_MODERATION')).toHaveTextContent('4');
    expect(screen.getByTestId('admin-badge-04_PARTNERS')).toHaveTextContent('2');
    expect(screen.getByTestId('admin-badge-03_LISTENERS')).toHaveTextContent('1');
    expect(screen.queryByTestId('admin-badge-05_FINANCE')).toBeNull();
  });

  it('4. OverviewAlertsIncidentCenter & MicroservicesHealthBar affichent des données 100% réelles sans chiffres fictifs', () => {
    const mockInbox: AdminInboxCountsState = {
      loading: false,
      computedAtIso: new Date().toISOString(),
      totalPending: 2,
      bySpace: {
        '00_OVERVIEW': 2,
        '01_MODERATION': 2,
        '01_CATALOGUE': 0,
        '02_STUDIO': 0,
        '03_LISTENERS': 0,
        '04_PARTNERS': 0,
        '05_FINANCE': 0,
        '06_ADS': 0,
        '07_INFRASTRUCTURE': 0,
        '08_SECURITY': 0,
      },
      tooltipsBySpace: {
        '01_MODERATION': '2 signalement(s) Fil ouverts',
      },
      breakdown: {
        openFeedReports: 2,
        openCommentReports: 0,
        openProReports: 0,
        openCreditDisputes: 0,
        pendingSubmissions: 0,
        pendingPasswordResets: 0,
        pendingBlueBadges: 0,
        suspendedPortals: 0,
        recentCriticalSecurity: 0,
        pendingSyncOps: 0,
        incompleteTracksCount: 0,
      },
      refresh: async () => {},
    };

    const { container } = render(
      <>
        <OverviewAlertsIncidentCenter
          onNavigateToSpace={vi.fn()}
          pendingSyncCount={0}
          tracksCount={17}
          usersCount={5}
          inbox={mockInbox}
          apiReachable={true}
          latencyMs={42}
        />
        <OverviewMicroservicesHealthBar
          onNavigateToSpace={vi.fn()}
          apiReachable={true}
          latencyMs={42}
          isRealtimeConnected={true}
          pendingSyncCount={0}
          securityAlertsCount={0}
        />
      </>
    );

    // Compteurs de filtres dynamiques réels (1 alerte active sur 7) — plus jamais le faux "(3)"/"(4)"
    expect(screen.getByText('Toutes (7)')).toBeInTheDocument();
    expect(screen.getByText('À traiter (1)')).toBeInTheDocument();
    expect(screen.getByText('Opérationnel (6)')).toBeInTheDocument();
    expect(screen.queryByText('À vérifier (3)')).toBeNull();
    expect(screen.queryByText('Opérationnel (4)')).toBeNull();

    // Zéro faux SLA 100.00% ni faux Mobile Money "Synchro"
    expect(container.textContent).not.toContain('100.00%');
    expect(container.textContent).toContain('42 ms');
    expect(container.textContent).toContain('Agrégateur');
  });

  it('5. Anti-lien (google.com) & anti-script (<script>) : chiffrement irréversible, signalement auto Admin et 3 décisions (Afficher / Laisser masqué / Supprimer)', async () => {
    resetSocialFeedServerForTests();
    resetAdminModerationEngineForTests();
    const app = createDropApiApp();

    // Test unitaire du moteur de neutralisation
    const check = sanitizeAndCensorContent(
      'Regardez google.com et <script>alert("xss")</script> maintenant'
    );
    expect(check.hasViolation).toBe(true);
    expect(check.hasLinks).toBe(true);
    expect(check.hasScripts).toBe(true);
    expect(check.publicSafeText).not.toContain('google.com');
    expect(check.publicSafeText).not.toContain('<script>');
    expect(check.publicSafeText).toContain('⟦DROP_CENSORED:LINK:');
    expect(check.publicSafeText).toContain('⟦DROP_CENSORED:SCRIPT:');

    const userToken = signServerSessionToken({
      id: 'usr-link-poster',
      email: 'poster@drop.ga',
      displayName: 'Posteur Lien',
      role: 'LISTENER',
    });
    const adminToken = signServerSessionToken({
      id: 'usr-sec-admin',
      email: 'admin@drop.ga',
      displayName: 'Admin Sécurité',
      role: 'ADMIN',
    });

    // 1) Publication contenant "google.com" -> publiée censurée publiquement + signalement auto Admin
    const postRes = await request(app)
      .post('/api/feed/posts')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        post: {
          archetype: 'TRACK_VINYL',
          caption: 'Allez voir google.com pour le clip',
          target: { kind: 'TRACK', trackId: 'tr-1', title: 'Tcham 4', entityName: 'Khavap Mawa' },
        },
      });
    expect(postRes.status).toBe(201);
    const postId = postRes.body.post.id as string;
    expect(postRes.body.post.caption).not.toContain('google.com');
    expect(postRes.body.post.caption).toContain('⟦DROP_CENSORED:LINK:');

    // Le Fil public ne reçoit JAMAIS l'URL brute
    const publicRes = await request(app).get('/api/feed/posts');
    const pubPost = publicRes.body.posts.find((p: { id: string }) => p.id === postId);
    expect(pubPost.caption).not.toContain('google.com');

    // L'Admin reçoit un signalement automatique avec le texte brut inspectable + violations
    const reportsRes = await request(app)
      .get('/api/admin/feed/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reportsRes.status).toBe(200);
    const autoReport = reportsRes.body.reports.find(
      (r: { postId: string; reasonId: string }) => r.postId === postId && r.reasonId === 'LINK_DETECTED'
    );
    expect(autoReport).toBeDefined();
    expect(autoReport.postSnapshot.rawUncensoredCaption).toContain('google.com');
    expect(autoReport.postSnapshot.detectedViolations.length).toBe(1);

    // 2) L'Admin décide d'Afficher tel quel (APPROVED_RESTORED) -> le lien réapparaît en texte approuvé
    const approveRes = await request(app)
      .patch(`/api/admin/feed/reports/${encodeURIComponent(autoReport.id)}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED_RESTORED' });
    expect(approveRes.status).toBe(200);

    const publicAfterApprove = await request(app).get('/api/feed/posts');
    const restoredPost = publicAfterApprove.body.posts.find((p: { id: string }) => p.id === postId);
    expect(restoredPost.caption).toContain('google.com');
    expect(restoredPost.censorApprovedByAdmin).toBe(true);

    // 3) Commentaire contenant un <script> -> chiffré, signalé auto, puis Admin choisit KEEP_CENSORED
    const cmtRes = await request(app)
      .post(`/api/feed/posts/${encodeURIComponent(postId)}/react`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ action: 'COMMENT', body: 'Test <script>document.cookie</script> ici' });
    expect(cmtRes.status).toBe(200);
    const lastComment = cmtRes.body.post.comments[cmtRes.body.post.comments.length - 1];
    expect(lastComment.body).not.toContain('<script>');
    expect(lastComment.body).toContain('⟦DROP_CENSORED:SCRIPT:');

    const cmtReports = await request(app)
      .get('/api/admin/feed/comment-reports')
      .set('Authorization', `Bearer ${adminToken}`);
    const autoCmtReport = cmtReports.body.reports.find(
      (r: { commentId: string; reasonId: string }) =>
        r.commentId === lastComment.id && r.reasonId === 'SCRIPT_DETECTED'
    );
    expect(autoCmtReport).toBeDefined();
    expect(autoCmtReport.rawUncensoredBody).toContain('<script>document.cookie</script>');

    const keepRes = await request(app)
      .patch(`/api/admin/feed/comment-reports/${encodeURIComponent(autoCmtReport.id)}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'KEEP_CENSORED' });
    expect(keepRes.status).toBe(200);
    expect(keepRes.body.report.status).toBe('KEEP_CENSORED');
  });

  it('6. Avertissement avant publication sur lien/script, rendu flouté non cliquable & modale d’inspection complète Admin', () => {
    // 1) Rendu public CensoredSafeText : zéro <a>, pilule floutée non cliquable
    const { container } = render(
      <CensoredSafeText text="Mon site google.com et <script>alert(1)</script>" />
    );
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).not.toContain('google.com');
    expect(container.textContent).not.toContain('alert(1)');
    expect(screen.getByTestId('drop-censored-link-pill')).toHaveClass('pointer-events-none');
    expect(screen.getByTestId('drop-censored-script-pill')).toHaveClass('pointer-events-none');

    // 2) FeedInlineComposer : avertit l'utilisateur dès la saisie de google.com et demande confirmation
    const onPublish = vi.fn();
    render(
      <FeedInlineComposer
        currentUserAvatar="GM"
        currentUserName="Ghislain"
        defaultTrackTarget={{
          kind: 'TRACK',
          trackId: 'tr-1',
          title: 'Tcham 4',
          entityName: 'Khavap Mawa',
          subtitle: 'Single',
          genre: 'Afro',
          cover: '',
        }}
        trackOptions={[]}
        albumOptions={[]}
        artistOptions={[]}
        onPublishCard={onPublish}
        onOpenCameraStudio={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Réagis à « Tcham 4 » sur React\./i }));
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Visitez google.com vite' } });
    expect(screen.getByTestId('fil-composer-policy-warning')).toBeInTheDocument();

    // 1er clic = avertissement / demande confirmation (ne publie pas encore)
    fireEvent.click(screen.getByRole('button', { name: /Avertissement : continuer/i }));
    expect(onPublish).not.toHaveBeenCalled();

    // 2e clic = l'utilisateur confirme publier malgré l'avertissement
    fireEvent.click(screen.getByRole('button', { name: /Publier quand même/i }));
    expect(onPublish).toHaveBeenCalledTimes(1);

    // 3) ModerationInspectionModal affiche le texte brut inerte + les 3 boutons de décision
    const onResolveFeed = vi.fn();
    render(
      <ModerationInspectionModal
        target={{
          kind: 'FEED',
          report: {
            id: 'frep-inspect-1',
            postId: 'post-inspect-1',
            reporterUserId: 'system-drop-guard',
            reporterName: 'Protocole Sécurité DROP (Auto)',
            reasonId: 'LINK_DETECTED',
            status: 'OPEN',
            adminNote: null,
            createdAtIso: new Date().toISOString(),
            reviewedAtIso: null,
            distinctReportersCount: 1,
            authorStrikesCount: 0,
            postSnapshot: {
              authorId: 'usr-1',
              authorName: 'Auditeur Test',
              authorHandle: '@auditeur',
              caption: 'Visitez ⟦DROP_CENSORED:LINK:▓▒░█▓▒░⟧ vite',
              rawUncensoredCaption: 'Visitez google.com vite',
              detectedViolations: [{ kind: 'LINK', original: 'google.com', cipher: '▓▒░█▓▒░' }],
              censorStatus: 'CENSORED_PENDING_ADMIN',
              archetype: 'TRACK_VINYL',
              targetTitle: 'Tcham 4',
              targetArtist: 'Khavap Mawa',
              hiddenByModeration: false,
            },
          },
        }}
        busy={false}
        reasonLabels={{ LINK_DETECTED: 'Lien externe censuré (Auto)' }}
        onClose={vi.fn()}
        onResolveFeed={onResolveFeed}
        onResolveComment={vi.fn()}
      />
    );

    expect(screen.getByTestId('admin-raw-security-inspection')).toHaveTextContent('google.com');
    fireEvent.click(screen.getByRole('button', { name: /Laisser masqué/i }));
    expect(onResolveFeed).toHaveBeenCalledWith('frep-inspect-1', 'KEEP_CENSORED', false);
  });
});
