import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type {
  AuditLogEntry,
  RetentionPreview,
  RetentionSettings,
  DpiaData,
  RopaData,
} from '../../shared/types';
import { DEFAULT_RETENTION_SETTINGS } from '../../shared/types/gdpr';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Button } from './shared';
import '../styles/gdpr.css';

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
        window.electronAPI.gdpr.getAuditLog({
          limit: auditPageSize,
          offset: auditPage * auditPageSize,
        }),
        window.electronAPI.gdpr.getAuditLogCount(),
      ]);
      setAuditLog(entries);
      setAuditLogCount(count);
    } catch (error) {
      console.error('Error loading audit log:', error);
    }
  }, [auditPage]);

  // --- Retention ---
  const loadRetention = useCallback(async () => {
    try {
      const settings = await window.electronAPI.gdpr.getRetentionSettings();
      setRetention(settings);
    } catch (error) {
      console.error('Error loading retention settings:', error);
    }
  }, []);

  const loadRetentionPreview = useCallback(async () => {
    try {
      const preview = await window.electronAPI.gdpr.getRetentionPreview();
      setRetentionPreview(preview);
    } catch (error) {
      console.error('Error loading retention preview:', error);
    }
  }, []);

  const saveRetention = async () => {
    try {
      const result = await window.electronAPI.gdpr.updateRetentionSettings(retention);
      if (result.success) showSuccess(t('gdpr.retention.saveSuccess'));
      else showError(result.error || t('common.error'));
    } catch (error) {
      showError(t('common.error'));
    }
  };

  const handleApplyRetention = async () => {
    try {
      const result = await window.electronAPI.gdpr.applyRetention();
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
      const data = await window.electronAPI.gdpr.getDpia();
      if (data) setDpia(data);
    } catch (error) {
      console.error('Error loading DPIA:', error);
    }
  }, []);

  const saveDpia = async () => {
    try {
      const result = await window.electronAPI.gdpr.saveDpia(dpia);
      if (result.success) showSuccess(t('gdpr.dpia.saveSuccess'));
      else showError(result.error || t('common.error'));
    } catch (error) {
      showError(t('common.error'));
    }
  };

  // --- ROPA ---
  const loadRopa = useCallback(async () => {
    try {
      const data = await window.electronAPI.gdpr.getRopa();
      if (data) setRopa(data);
    } catch (error) {
      console.error('Error loading ROPA:', error);
    }
  }, []);

  const saveRopa = async () => {
    try {
      const result = await window.electronAPI.gdpr.saveRopa(ropa);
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

  return (
    <div className="view active">
      <div className="view-header">
        <h2>{t('gdpr.title')}</h2>
      </div>

      <div className="gdpr-container">
        <div className="gdpr-tabs">
          {tabs.map(tab => (
            <button
              key={tab.id}
              className={`gdpr-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Privacy Policy Tab */}
        {activeTab === 'privacy' && (
          <div className="gdpr-section">
            <div className="gdpr-privacy-policy">
              <h4>{t('gdpr.privacy.dataCollected.title')}</h4>
              <p>{t('gdpr.privacy.dataCollected.description')}</p>
              <ul>
                <li>{t('gdpr.privacy.dataCollected.identity')}</li>
                <li>{t('gdpr.privacy.dataCollected.contact')}</li>
                <li>{t('gdpr.privacy.dataCollected.health')}</li>
                <li>{t('gdpr.privacy.dataCollected.billing')}</li>
              </ul>

              <h4>{t('gdpr.privacy.purpose.title')}</h4>
              <p>{t('gdpr.privacy.purpose.description')}</p>

              <h4>{t('gdpr.privacy.legalBasis.title')}</h4>
              <p>{t('gdpr.privacy.legalBasis.description')}</p>

              <h4>{t('gdpr.privacy.retention.title')}</h4>
              <p>{t('gdpr.privacy.retention.description')}</p>

              <h4>{t('gdpr.privacy.rights.title')}</h4>
              <p>{t('gdpr.privacy.rights.description')}</p>
              <ul>
                <li>{t('gdpr.privacy.rights.access')}</li>
                <li>{t('gdpr.privacy.rights.rectification')}</li>
                <li>{t('gdpr.privacy.rights.erasure')}</li>
                <li>{t('gdpr.privacy.rights.portability')}</li>
                <li>{t('gdpr.privacy.rights.restriction')}</li>
                <li>{t('gdpr.privacy.rights.objection')}</li>
              </ul>

              <h4>{t('gdpr.privacy.security.title')}</h4>
              <p>{t('gdpr.privacy.security.description')}</p>

              <h4>{t('gdpr.privacy.thirdParty.title')}</h4>
              <p>{t('gdpr.privacy.thirdParty.description')}</p>
            </div>
          </div>
        )}

        {/* Audit Log Tab */}
        {activeTab === 'audit' && (
          <div className="gdpr-section">
            <p
              style={{ marginBottom: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}
            >
              {t('gdpr.audit.description', { count: auditLogCount })}
            </p>
            <div style={{ maxHeight: '400px', overflow: 'auto' }}>
              <table className="gdpr-audit-table">
                <thead>
                  <tr>
                    <th>{t('gdpr.audit.timestamp')}</th>
                    <th>{t('gdpr.audit.action')}</th>
                    <th>{t('gdpr.audit.entityType')}</th>
                    <th>{t('gdpr.audit.entityId')}</th>
                    <th>{t('gdpr.audit.details')}</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLog.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          textAlign: 'center',
                          padding: '2rem',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {t('gdpr.audit.empty')}
                      </td>
                    </tr>
                  ) : (
                    auditLog.map(entry => (
                      <tr key={entry.id}>
                        <td>{new Date(entry.timestamp).toLocaleString()}</td>
                        <td>
                          {t(`gdpr.audit.actions.${entry.action}`, {
                            defaultValue: entry.action,
                          })}
                        </td>
                        <td>
                          {t(`gdpr.audit.entityTypes.${entry.entityType}`, {
                            defaultValue: entry.entityType,
                          })}
                        </td>
                        <td>{entry.entityId ?? '-'}</td>
                        <td>{entry.details ?? '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {auditLogCount > auditPageSize && (
              <div
                style={{
                  display: 'flex',
                  gap: '0.5rem',
                  marginTop: '1rem',
                  justifyContent: 'center',
                }}
              >
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={auditPage === 0}
                  onClick={() => setAuditPage(p => p - 1)}
                >
                  &larr;
                </Button>
                <span style={{ padding: '0.3rem 0.75rem', fontSize: '0.85rem' }}>
                  {auditPage + 1} / {Math.ceil(auditLogCount / auditPageSize)}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  disabled={(auditPage + 1) * auditPageSize >= auditLogCount}
                  onClick={() => setAuditPage(p => p + 1)}
                >
                  &rarr;
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Retention Tab */}
        {activeTab === 'retention' && (
          <div className="gdpr-section">
            <div className="gdpr-info-card">{t('gdpr.retention.description')}</div>
            <div className="gdpr-retention-settings">
              <div className="gdpr-retention-row">
                <label>{t('gdpr.retention.enabled')}</label>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={retention.enabled}
                    onChange={e => setRetention(prev => ({ ...prev, enabled: e.target.checked }))}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>
              <div className="gdpr-retention-row">
                <label>{t('gdpr.retention.patientMonths')}</label>
                <input
                  type="number"
                  min={1}
                  value={retention.patientRetentionMonths}
                  onChange={e =>
                    setRetention(prev => ({
                      ...prev,
                      patientRetentionMonths: parseInt(e.target.value) || 240,
                    }))
                  }
                />
              </div>
              <div className="gdpr-retention-row">
                <label>{t('gdpr.retention.invoiceMonths')}</label>
                <input
                  type="number"
                  min={1}
                  value={retention.invoiceRetentionMonths}
                  onChange={e =>
                    setRetention(prev => ({
                      ...prev,
                      invoiceRetentionMonths: parseInt(e.target.value) || 120,
                    }))
                  }
                />
              </div>
              <div className="gdpr-retention-row">
                <label>{t('gdpr.retention.auditMonths')}</label>
                <input
                  type="number"
                  min={1}
                  value={retention.auditLogRetentionMonths}
                  onChange={e =>
                    setRetention(prev => ({
                      ...prev,
                      auditLogRetentionMonths: parseInt(e.target.value) || 36,
                    }))
                  }
                />
              </div>
              {retention.lastCleanupDate && (
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {t('gdpr.retention.lastCleanup', {
                    date: new Date(retention.lastCleanupDate).toLocaleDateString(),
                  })}
                </p>
              )}
            </div>

            <div className="gdpr-info-card">
              <h4 style={{ margin: 0 }}>{t('gdpr.retention.previewTitle')}</h4>
              <p style={{ marginBottom: 0 }}>
                {t('gdpr.retention.previewExpiredPatients', {
                  count: retentionPreviewExpiredPatientIdsCount,
                })}
              </p>
              <p style={{ marginBottom: 0 }}>
                {t('gdpr.retention.previewExpiredPatientIds', {
                  ids: retentionPreviewExpiredPatientIdsText,
                })}
              </p>
              <p style={{ marginBottom: 0 }}>
                {t('gdpr.retention.previewExpiredAuditLogs', {
                  count: retentionPreview.expiredAuditLogCount,
                })}
              </p>
            </div>

            <div className="gdpr-actions">
              <Button type="button" variant="primary" onClick={saveRetention}>
                {t('common.save')}
              </Button>
              {retention.enabled && (
                <Button type="button" variant="secondary" onClick={handleApplyRetention}>
                  {t('gdpr.retention.runCleanup')}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* DPIA Tab */}
        {activeTab === 'dpia' && (
          <div className="gdpr-section">
            <div className="gdpr-info-card">{t('gdpr.dpia.description')}</div>
            {dpia.lastUpdated && (
              <p
                style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}
              >
                {t('gdpr.dpia.lastUpdated', {
                  date: new Date(dpia.lastUpdated).toLocaleDateString(),
                })}
              </p>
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
              <div key={field.key} className="gdpr-form-group">
                <label>{field.label}</label>
                {field.textarea ? (
                  <textarea
                    value={(dpia as Record<string, string>)[field.key] || ''}
                    onChange={e => setDpia(prev => ({ ...prev, [field.key]: e.target.value }))}
                    rows={3}
                  />
                ) : (
                  <input
                    type="text"
                    value={(dpia as Record<string, string>)[field.key] || ''}
                    onChange={e => setDpia(prev => ({ ...prev, [field.key]: e.target.value }))}
                  />
                )}
              </div>
            ))}
            <div className="gdpr-actions">
              <Button type="button" variant="primary" onClick={saveDpia}>
                {t('common.save')}
              </Button>
            </div>
          </div>
        )}

        {/* ROPA Tab */}
        {activeTab === 'ropa' && (
          <div className="gdpr-section">
            <div className="gdpr-info-card">{t('gdpr.ropa.description')}</div>
            {ropa.lastUpdated && (
              <p
                style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}
              >
                {t('gdpr.ropa.lastUpdated', {
                  date: new Date(ropa.lastUpdated).toLocaleDateString(),
                })}
              </p>
            )}
            {[
              { key: 'controllerName', label: t('gdpr.ropa.controllerName') },
              { key: 'controllerAddress', label: t('gdpr.ropa.controllerAddress') },
              { key: 'controllerContact', label: t('gdpr.ropa.controllerContact') },
              { key: 'dpoName', label: t('gdpr.ropa.dpoName') },
              { key: 'dpoContact', label: t('gdpr.ropa.dpoContact') },
            ].map(field => (
              <div key={field.key} className="gdpr-form-group">
                <label>{field.label}</label>
                <input
                  type="text"
                  value={(ropa as Record<string, string>)[field.key] || ''}
                  onChange={e => setRopa(prev => ({ ...prev, [field.key]: e.target.value }))}
                />
              </div>
            ))}
            <div className="gdpr-actions">
              <Button type="button" variant="primary" onClick={saveRopa}>
                {t('common.save')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default GdprView;
