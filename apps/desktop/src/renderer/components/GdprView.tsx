import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import {
  applyGdprRetention,
  getGdprAuditLog,
  getGdprAuditLogCount,
  getGdprDpia,
  getGdprRetentionPreview,
  getGdprRetentionSettings,
  getGdprRopa,
  saveGdprDpia,
  saveGdprRopa,
  updateGdprRetentionSettings,
} from '@/application-client/gdpr-client';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type {
  AuditLogEntry,
  RetentionPreview,
  RetentionSettings,
  DpiaData,
  RopaData,
} from '../../shared/types';
import { DEFAULT_RETENTION_SETTINGS } from '../../shared/types/gdpr';
import { useNotificationContext } from '../contexts/NotificationContext';

type GdprTab = 'privacy' | 'audit' | 'retention' | 'dpia' | 'ropa';

const GdprView: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [activeTab, setActiveTab] = useState<GdprTab>('privacy');

  // Audit log state
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [auditLogCount, setAuditLogCount] = useState(0);
  const [auditPage, setAuditPage] = useState(0);
  const auditPageSize = 50;

  // Retention state
  const [retention, setRetention] = useState<RetentionSettings>({ ...DEFAULT_RETENTION_SETTINGS });
  const [retentionPreview, setRetentionPreview] = useState<RetentionPreview>({
    expiredPatientIds: [],
    expiredAuditLogCount: 0,
  });

  // DPIA state
  const [dpia, setDpia] = useState<DpiaData>({});

  // ROPA state
  const [ropa, setRopa] = useState<RopaData>({});

  // --- Audit log ---
  const loadAuditLog = useCallback(async () => {
    try {
      const [entries, count] = await Promise.all([
        getGdprAuditLog({
          limit: auditPageSize,
          offset: auditPage * auditPageSize,
        }),
        getGdprAuditLogCount(),
      ]);
      setAuditLog(entries);
      setAuditLogCount(count);
    } catch (error) {
      console.error('Error loading audit log:', error);
      showError(t('common.error'));
    }
  }, [auditPage, showError, t]);

  // --- Retention ---
  const loadRetention = useCallback(async () => {
    try {
      const settings = await getGdprRetentionSettings();
      setRetention(settings);
    } catch (error) {
      console.error('Error loading retention settings:', error);
      showError(t('common.error'));
    }
  }, [showError, t]);

  const loadRetentionPreview = useCallback(async () => {
    try {
      const preview = await getGdprRetentionPreview();
      setRetentionPreview(preview);
    } catch (error) {
      console.error('Error loading retention preview:', error);
      showError(t('common.error'));
    }
  }, [showError, t]);

  const saveRetention = async () => {
    try {
      const result = await updateGdprRetentionSettings(retention);
      if (result.success) showSuccess(t('gdpr.retention.saveSuccess'));
      else showError(result.error || t('common.error'));
    } catch (error) {
      showError(t('common.error'));
    }
  };

  const handleApplyRetention = async () => {
    try {
      const result = await applyGdprRetention();
      if (result.success) {
        showSuccess(t('gdpr.retention.cleanupSuccess', { count: result.purgedLogs || 0 }));
        loadRetention();
      } else {
        showError(result.error || t('common.error'));
      }
    } catch (error) {
      showError(t('common.error'));
    }
  };

  const retentionPreviewExpiredPatientIdsCount: number = retentionPreview.expiredPatientIds.length;
  const retentionPreviewExpiredPatientIdsText: string =
    retentionPreviewExpiredPatientIdsCount === 0
      ? '-'
      : retentionPreview.expiredPatientIds.slice(0, 25).join(', ') +
        (retentionPreviewExpiredPatientIdsCount > 25
          ? `... (+${retentionPreviewExpiredPatientIdsCount - 25} more)`
          : '');

  // --- DPIA ---
  const loadDpia = useCallback(async () => {
    try {
      const data = await getGdprDpia();
      if (data) setDpia(data);
    } catch (error) {
      console.error('Error loading DPIA:', error);
      showError(t('common.error'));
    }
  }, [showError, t]);

  const saveDpia = async () => {
    try {
      const result = await saveGdprDpia(dpia);
      if (result.success) showSuccess(t('gdpr.dpia.saveSuccess'));
      else showError(result.error || t('common.error'));
    } catch (error) {
      showError(t('common.error'));
    }
  };

  // --- ROPA ---
  const loadRopa = useCallback(async () => {
    try {
      const data = await getGdprRopa();
      if (data) setRopa(data);
    } catch (error) {
      console.error('Error loading ROPA:', error);
      showError(t('common.error'));
    }
  }, [showError, t]);

  const saveRopa = async () => {
    try {
      const result = await saveGdprRopa(ropa);
      if (result.success) showSuccess(t('gdpr.ropa.saveSuccess'));
      else showError(result.error || t('common.error'));
    } catch (error) {
      showError(t('common.error'));
    }
  };

  useEffect(() => {
    const load = async () => {
      if (activeTab === 'audit') await loadAuditLog();
      else if (activeTab === 'retention') {
        await loadRetention();
        await loadRetentionPreview();
      } else if (activeTab === 'dpia') await loadDpia();
      else if (activeTab === 'ropa') await loadRopa();
    };
    void load();
  }, [activeTab, loadAuditLog, loadRetention, loadRetentionPreview, loadDpia, loadRopa]);

  useEffect(() => {
    if (activeTab === 'audit') {
      const id = setTimeout(() => void loadAuditLog(), 0);
      return () => clearTimeout(id);
    }
  }, [activeTab, auditPage, loadAuditLog]);

  const tabs: { id: GdprTab; label: string }[] = [
    { id: 'privacy', label: t('gdpr.tabs.privacy') },
    { id: 'audit', label: t('gdpr.tabs.audit') },
    { id: 'retention', label: t('gdpr.tabs.retention') },
    { id: 'dpia', label: t('gdpr.tabs.dpia') },
    { id: 'ropa', label: t('gdpr.tabs.ropa') },
  ];
  const tabIds: GdprTab[] = tabs.map(tab => tab.id);

  const handleTabKeyDown =
    (tabId: GdprTab) =>
    (event: React.KeyboardEvent<HTMLButtonElement>): void => {
      const currentIndex = tabIds.indexOf(tabId);
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setActiveTab(tabIds[(currentIndex + 1) % tabIds.length]);
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setActiveTab(tabIds[(currentIndex - 1 + tabIds.length) % tabIds.length]);
        return;
      }
      if (event.key === 'Home') {
        event.preventDefault();
        setActiveTab(tabIds[0]);
        return;
      }
      if (event.key === 'End') {
        event.preventDefault();
        setActiveTab(tabIds[tabIds.length - 1]);
      }
    };

  return (
    <FeaturePageLayout>
      <Box sx={[pageLayoutSx.contentSurface, pageLayoutSx.gdprContainer, { p: 2.5 }]}>
        <Box sx={pageLayoutSx.gdprTabs} role="tablist" aria-label={t('gdpr.title')}>
          {tabs.map(tab => (
            <Box
              key={tab.id}
              component="button"
              type="button"
              sx={[pageLayoutSx.gdprTab, activeTab === tab.id && pageLayoutSx.gdprTabActive]}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={handleTabKeyDown(tab.id)}
              role="tab"
              id={`gdpr-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`gdpr-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
            >
              {tab.label}
            </Box>
          ))}
        </Box>

        {/* Privacy Policy Tab */}
        {activeTab === 'privacy' && (
          <Box
            sx={pageLayoutSx.gdprSection}
            role="tabpanel"
            id="gdpr-panel-privacy"
            aria-labelledby="gdpr-tab-privacy"
          >
            <Box sx={pageLayoutSx.gdprPrivacyPolicy}>
              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.dataCollected.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.dataCollected.description')}
              </Typography>
              <Box component="ul" sx={pageLayoutSx.gdprPrivacyPolicyUl}>
                <li>{t('gdpr.privacy.dataCollected.identity')}</li>
                <li>{t('gdpr.privacy.dataCollected.contact')}</li>
                <li>{t('gdpr.privacy.dataCollected.health')}</li>
                <li>{t('gdpr.privacy.dataCollected.billing')}</li>
              </Box>

              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.purpose.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.purpose.description')}
              </Typography>

              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.legalBasis.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.legalBasis.description')}
              </Typography>

              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.retention.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.retention.description')}
              </Typography>

              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.rights.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.rights.description')}
              </Typography>
              <Box component="ul" sx={pageLayoutSx.gdprPrivacyPolicyUl}>
                <li>{t('gdpr.privacy.rights.access')}</li>
                <li>{t('gdpr.privacy.rights.rectification')}</li>
                <li>{t('gdpr.privacy.rights.erasure')}</li>
                <li>{t('gdpr.privacy.rights.portability')}</li>
                <li>{t('gdpr.privacy.rights.restriction')}</li>
                <li>{t('gdpr.privacy.rights.objection')}</li>
              </Box>

              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.security.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.security.description')}
              </Typography>

              <Typography component="h4" sx={pageLayoutSx.gdprPrivacyPolicyH4}>
                {t('gdpr.privacy.thirdParty.title')}
              </Typography>
              <Typography component="p" sx={pageLayoutSx.gdprPrivacyPolicyP}>
                {t('gdpr.privacy.thirdParty.description')}
              </Typography>
            </Box>
          </Box>
        )}

        {/* Audit Log Tab */}
        {activeTab === 'audit' && (
          <Box
            sx={pageLayoutSx.gdprSection}
            role="tabpanel"
            id="gdpr-panel-audit"
            aria-labelledby="gdpr-tab-audit"
          >
            <Typography
              component="p"
              sx={{ mb: 2, fontSize: '0.85rem', color: 'var(--text-secondary)' }}
            >
              {t('gdpr.audit.description', { count: auditLogCount })}
            </Typography>
            <Box sx={{ maxHeight: 400, overflow: 'auto' }}>
              <Table sx={pageLayoutSx.gdprAuditTable} size="small">
                <TableHead>
                  <TableRow>
                    <TableCell component="th" sx={pageLayoutSx.gdprAuditTh}>
                      {t('gdpr.audit.timestamp')}
                    </TableCell>
                    <TableCell component="th" sx={pageLayoutSx.gdprAuditTh}>
                      {t('gdpr.audit.action')}
                    </TableCell>
                    <TableCell component="th" sx={pageLayoutSx.gdprAuditTh}>
                      {t('gdpr.audit.entityType')}
                    </TableCell>
                    <TableCell component="th" sx={pageLayoutSx.gdprAuditTh}>
                      {t('gdpr.audit.entityId')}
                    </TableCell>
                    <TableCell component="th" sx={pageLayoutSx.gdprAuditTh}>
                      {t('gdpr.audit.details')}
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {auditLog.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        sx={[
                          pageLayoutSx.gdprAuditTd,
                          { textAlign: 'center', py: 4, color: 'var(--text-secondary)' },
                        ]}
                      >
                        {t('gdpr.audit.empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    auditLog.map(entry => (
                      <TableRow key={entry.id} sx={pageLayoutSx.gdprAuditTr}>
                        <TableCell sx={pageLayoutSx.gdprAuditTd}>
                          {new Date(entry.timestamp).toLocaleString()}
                        </TableCell>
                        <TableCell sx={pageLayoutSx.gdprAuditTd}>
                          {t(`gdpr.audit.actions.${entry.action}`, {
                            defaultValue: entry.action,
                          })}
                        </TableCell>
                        <TableCell sx={pageLayoutSx.gdprAuditTd}>
                          {t(`gdpr.audit.entityTypes.${entry.entityType}`, {
                            defaultValue: entry.entityType,
                          })}
                        </TableCell>
                        <TableCell sx={pageLayoutSx.gdprAuditTd}>{entry.entityId ?? '-'}</TableCell>
                        <TableCell sx={pageLayoutSx.gdprAuditTd}>{entry.details ?? '-'}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Box>
            {auditLogCount > auditPageSize && (
              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  mt: 2,
                  justifyContent: 'center',
                }}
              >
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  size="small"
                  disabled={auditPage === 0}
                  onClick={() => setAuditPage(p => p - 1)}
                >
                  &larr;
                </Button>
                <Box component="span" sx={{ py: 0.5, px: 1.5, fontSize: '0.85rem' }}>
                  {auditPage + 1} / {Math.ceil(auditLogCount / auditPageSize)}
                </Box>
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  size="small"
                  disabled={(auditPage + 1) * auditPageSize >= auditLogCount}
                  onClick={() => setAuditPage(p => p + 1)}
                >
                  &rarr;
                </Button>
              </Box>
            )}
          </Box>
        )}

        {/* Retention Tab */}
        {activeTab === 'retention' && (
          <Box
            sx={pageLayoutSx.gdprSection}
            role="tabpanel"
            id="gdpr-panel-retention"
            aria-labelledby="gdpr-tab-retention"
          >
            <Box sx={pageLayoutSx.gdprInfoCard}>{t('gdpr.retention.description')}</Box>
            <Box sx={pageLayoutSx.gdprRetentionSettings}>
              <Box sx={pageLayoutSx.gdprRetentionRow}>
                <label>{t('gdpr.retention.enabled')}</label>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={retention.enabled}
                    onChange={e => setRetention(prev => ({ ...prev, enabled: e.target.checked }))}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </Box>
              <Box sx={pageLayoutSx.gdprRetentionRow}>
                <label>{t('gdpr.retention.patientMonths')}</label>
                <Box
                  component="input"
                  type="number"
                  min={1}
                  sx={pageLayoutSx.gdprRetentionNumberInput}
                  value={retention.patientRetentionMonths}
                  onChange={e =>
                    setRetention(prev => ({
                      ...prev,
                      patientRetentionMonths: parseInt(e.target.value) || 240,
                    }))
                  }
                />
              </Box>
              <Box sx={pageLayoutSx.gdprRetentionRow}>
                <label>{t('gdpr.retention.invoiceMonths')}</label>
                <Box
                  component="input"
                  type="number"
                  min={1}
                  sx={pageLayoutSx.gdprRetentionNumberInput}
                  value={retention.invoiceRetentionMonths}
                  onChange={e =>
                    setRetention(prev => ({
                      ...prev,
                      invoiceRetentionMonths: parseInt(e.target.value) || 120,
                    }))
                  }
                />
              </Box>
              <Box sx={pageLayoutSx.gdprRetentionRow}>
                <label>{t('gdpr.retention.auditMonths')}</label>
                <Box
                  component="input"
                  type="number"
                  min={1}
                  sx={pageLayoutSx.gdprRetentionNumberInput}
                  value={retention.auditLogRetentionMonths}
                  onChange={e =>
                    setRetention(prev => ({
                      ...prev,
                      auditLogRetentionMonths: parseInt(e.target.value) || 36,
                    }))
                  }
                />
              </Box>
              {retention.lastCleanupDate && (
                <Typography
                  component="p"
                  sx={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}
                >
                  {t('gdpr.retention.lastCleanup', {
                    date: new Date(retention.lastCleanupDate).toLocaleDateString(),
                  })}
                </Typography>
              )}
            </Box>

            <Box sx={pageLayoutSx.gdprInfoCard}>
              <Typography component="h4" sx={{ m: 0 }}>
                {t('gdpr.retention.previewTitle')}
              </Typography>
              <Typography component="p" sx={{ mb: 0 }}>
                {t('gdpr.retention.previewExpiredPatients', {
                  count: retentionPreviewExpiredPatientIdsCount,
                })}
              </Typography>
              <Typography component="p" sx={{ mb: 0 }}>
                {t('gdpr.retention.previewExpiredPatientIds', {
                  ids: retentionPreviewExpiredPatientIdsText,
                })}
              </Typography>
              <Typography component="p" sx={{ mb: 0 }}>
                {t('gdpr.retention.previewExpiredAuditLogs', {
                  count: retentionPreview.expiredAuditLogCount,
                })}
              </Typography>
            </Box>

            <Box sx={pageLayoutSx.gdprActions}>
              <Button type="button" variant="contained" color="primary" onClick={saveRetention}>
                {t('common.save')}
              </Button>
              {retention.enabled && (
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  onClick={handleApplyRetention}
                >
                  {t('gdpr.retention.runCleanup')}
                </Button>
              )}
            </Box>
          </Box>
        )}

        {/* DPIA Tab */}
        {activeTab === 'dpia' && (
          <Box
            sx={pageLayoutSx.gdprSection}
            role="tabpanel"
            id="gdpr-panel-dpia"
            aria-labelledby="gdpr-tab-dpia"
          >
            <Box sx={pageLayoutSx.gdprInfoCard}>{t('gdpr.dpia.description')}</Box>
            {dpia.lastUpdated && (
              <Typography
                component="p"
                sx={{ fontSize: '0.8rem', color: 'var(--text-secondary)', mb: 2 }}
              >
                {t('gdpr.dpia.lastUpdated', {
                  date: new Date(dpia.lastUpdated).toLocaleDateString(),
                })}
              </Typography>
            )}
            {[
              { key: 'controllerName', label: t('gdpr.dpia.controllerName') },
              { key: 'controllerContact', label: t('gdpr.dpia.controllerContact') },
              {
                key: 'processingDescription',
                label: t('gdpr.dpia.processingDescription'),
                textarea: true,
              },
              {
                key: 'processingPurposes',
                label: t('gdpr.dpia.processingPurposes'),
                textarea: true,
              },
              { key: 'legalBasis', label: t('gdpr.dpia.legalBasis'), textarea: true },
              { key: 'dataCategories', label: t('gdpr.dpia.dataCategories'), textarea: true },
              { key: 'dataSubjects', label: t('gdpr.dpia.dataSubjects') },
              { key: 'retentionPeriods', label: t('gdpr.dpia.retentionPeriods'), textarea: true },
              { key: 'securityMeasures', label: t('gdpr.dpia.securityMeasures'), textarea: true },
              { key: 'riskAssessment', label: t('gdpr.dpia.riskAssessment'), textarea: true },
              { key: 'riskMitigation', label: t('gdpr.dpia.riskMitigation'), textarea: true },
            ].map(field => (
              <Box key={field.key} sx={pageLayoutSx.gdprFormGroup}>
                <label>{field.label}</label>
                {field.textarea ? (
                  <Box
                    component="textarea"
                    sx={layoutSx.formControlMultiline}
                    value={(dpia as Record<string, string>)[field.key] || ''}
                    onChange={e => setDpia(prev => ({ ...prev, [field.key]: e.target.value }))}
                    rows={3}
                  />
                ) : (
                  <Box
                    component="input"
                    type="text"
                    sx={layoutSx.formControl}
                    value={(dpia as Record<string, string>)[field.key] || ''}
                    onChange={e => setDpia(prev => ({ ...prev, [field.key]: e.target.value }))}
                  />
                )}
              </Box>
            ))}
            <Box sx={pageLayoutSx.gdprActions}>
              <Button type="button" variant="contained" color="primary" onClick={saveDpia}>
                {t('common.save')}
              </Button>
            </Box>
          </Box>
        )}

        {/* ROPA Tab */}
        {activeTab === 'ropa' && (
          <Box
            sx={pageLayoutSx.gdprSection}
            role="tabpanel"
            id="gdpr-panel-ropa"
            aria-labelledby="gdpr-tab-ropa"
          >
            <Box sx={pageLayoutSx.gdprInfoCard}>{t('gdpr.ropa.description')}</Box>
            {ropa.lastUpdated && (
              <Typography
                component="p"
                sx={{ fontSize: '0.8rem', color: 'var(--text-secondary)', mb: 2 }}
              >
                {t('gdpr.ropa.lastUpdated', {
                  date: new Date(ropa.lastUpdated).toLocaleDateString(),
                })}
              </Typography>
            )}
            {[
              { key: 'controllerName', label: t('gdpr.ropa.controllerName') },
              { key: 'controllerAddress', label: t('gdpr.ropa.controllerAddress') },
              { key: 'controllerContact', label: t('gdpr.ropa.controllerContact') },
              { key: 'dpoName', label: t('gdpr.ropa.dpoName') },
              { key: 'dpoContact', label: t('gdpr.ropa.dpoContact') },
            ].map(field => (
              <Box key={field.key} sx={pageLayoutSx.gdprFormGroup}>
                <label>{field.label}</label>
                <Box
                  component="input"
                  type="text"
                  sx={layoutSx.formControl}
                  value={(ropa as Record<string, string>)[field.key] || ''}
                  onChange={e => setRopa(prev => ({ ...prev, [field.key]: e.target.value }))}
                />
              </Box>
            ))}
            <Box sx={pageLayoutSx.gdprActions}>
              <Button type="button" variant="contained" color="primary" onClick={saveRopa}>
                {t('common.save')}
              </Button>
            </Box>
          </Box>
        )}
      </Box>
    </FeaturePageLayout>
  );
};

export default GdprView;
