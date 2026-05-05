import { useNavigation } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { UpdatePatientInput } from '@practice-manager/shared';

import {
  deletePatientGdprCompliant,
  getPatientById,
  updatePatient,
} from '@/application-client/patients-gateway';
import { useFormatters } from '@/hooks/use-formatters';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';

export default function PatientDetailScreen(): ReactElement {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatters();
  const navigation = useNavigation();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const patientId = Number(idParam);
  const theme = useAppTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [consentRenew, setConsentRenew] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [consentAt, setConsentAt] = useState<string | undefined>(undefined);
  const [isAbsent, setIsAbsent] = useState(false);
  const consentPreviewRef = useRef<string>('');

  const loadPatient = useCallback(async (): Promise<void> => {
    if (!Number.isFinite(patientId) || patientId <= 0) {
      setIsAbsent(true);
      setIsLoading(false);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.invalidPatientId'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
      return;
    }
    setIsLoading(true);
    setIsAbsent(false);
    try {
      const patient = await getPatientById(patientId);
      if (patient == null) {
        setIsAbsent(true);
        Alert.alert(t('mobile.screens.errors.notFound'), t('mobile.screens.errors.patientMissing'), [
          { text: t('common.ok'), onPress: () => router.back() },
        ]);
        return;
      }
      setDisplayName(`${patient.firstName} ${patient.lastName}`.trim());
      setFirstName(patient.firstName);
      setLastName(patient.lastName);
      setPhone(patient.phone ?? '');
      setEmail(patient.email ?? '');
      setNotes(patient.notes ?? '');
      setConsentAt(patient.consentGivenAt);
      setConsentRenew(false);
    } catch (error) {
      console.error('Patient load failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadPatientSheet'));
    } finally {
      setIsLoading(false);
    }
  }, [patientId, router, t]);

  useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: displayName.length > 0 ? displayName : t('mobile.screens.patientDetail.sheetTitle'),
    });
  }, [navigation, displayName, t]);

  const handleStartEdit = (): void => {
    setIsEditing(true);
    setConsentRenew(false);
  };

  const handleCancelEdit = (): void => {
    setIsEditing(false);
    setConsentRenew(false);
    void loadPatient();
  };

  const handleSave = async (): Promise<void> => {
    const fn = firstName.trim();
    const ln = lastName.trim();
    if (fn.length === 0 || ln.length === 0) {
      Alert.alert(
        t('mobile.screens.validation.requiredNameTitle'),
        t('mobile.screens.validation.requiredNameBody')
      );
      return;
    }
    setIsSaving(true);
    try {
      const patch: UpdatePatientInput = {
        firstName: fn,
        lastName: ln,
        phone: phone.trim().length > 0 ? phone.trim() : undefined,
        email: email.trim().length > 0 ? email.trim() : undefined,
        notes: notes.trim().length > 0 ? notes.trim() : undefined,
      };
      if (consentRenew) {
        patch.consentGivenAt = new Date().toISOString();
      }
      const updated = await updatePatient(patientId, patch);
      setDisplayName(`${updated.firstName} ${updated.lastName}`.trim());
      setIsEditing(false);
      setConsentRenew(false);
      setFirstName(updated.firstName);
      setLastName(updated.lastName);
      setPhone(updated.phone ?? '');
      setEmail(updated.email ?? '');
      setNotes(updated.notes ?? '');
      setConsentAt(updated.consentGivenAt);
    } catch (error) {
      console.error('Patient update failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('patients.saveError'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = (): void => {
    Alert.alert(
      t('mobile.screens.patientDetail.deleteTitle'),
      t('mobile.screens.patientDetail.deleteMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => void handleDelete(),
        },
      ]
    );
  };

  const handleDelete = async (): Promise<void> => {
    try {
      const ok = await deletePatientGdprCompliant(patientId);
      if (!ok) {
        Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.deleteFailed'));
        return;
      }
      router.back();
    } catch (error) {
      console.error('Patient delete failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.deleteFailed'));
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!Number.isFinite(patientId) || patientId <= 0) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>{t('mobile.screens.errors.invalidId')}</Text>
      </View>
    );
  }

  if (!isLoading && isAbsent) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>
          {t('mobile.screens.errors.patientNotFoundShort')}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[getListCardStyle(theme, false), styles.heroCard]}>
        <Text style={[styles.heroKicker, { color: theme.colors.textTertiary }]}>
          {t('mobile.screens.patientDetail.heroKicker')}
        </Text>
        <Text style={[styles.heroName, { color: theme.colors.text }]}>{displayName}</Text>
      </View>
      <View style={[getListCardStyle(theme, false), styles.formCard]}>
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('patients.firstName')}</Text>
      <TextInput
        value={firstName}
        onChangeText={setFirstName}
        editable={isEditing}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderColor: theme.colors.borderSubtle,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel={t('patients.firstName')}
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('patients.lastName')}</Text>
      <TextInput
        value={lastName}
        onChangeText={setLastName}
        editable={isEditing}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderColor: theme.colors.borderSubtle,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel={t('patients.lastName')}
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('patients.phone')}</Text>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        editable={isEditing}
        keyboardType="phone-pad"
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderColor: theme.colors.borderSubtle,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel={t('patients.phone')}
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('patients.email')}</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={isEditing}
        keyboardType="email-address"
        autoCapitalize="none"
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderColor: theme.colors.borderSubtle,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel={t('patients.email')}
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('patients.notes')}</Text>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        editable={isEditing}
        multiline
        style={[
          styles.input,
          styles.notesInput,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderColor: theme.colors.borderSubtle,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel={t('patients.notes')}
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
        {t('mobile.screens.patientDetail.consentTimestamp')}
      </Text>
      <Text style={[styles.readOnlyLine, { color: theme.colors.text }]}>
        {isEditing && consentRenew
          ? t('mobile.screens.patientDetail.consentNewPreview', {
              date: formatDateTime(consentPreviewRef.current),
            })
          : consentAt == null || consentAt.length === 0
            ? t('mobile.screens.patientDetail.notRecorded')
            : formatDateTime(consentAt)}
      </Text>
      {!isEditing ? (
        <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.patientDetail.consentHint')}
        </Text>
      ) : null}
      {isEditing ? (
        <Pressable
          onPress={() => {
            setConsentRenew((previous) => {
              const next = !previous;
              if (next) {
                consentPreviewRef.current = new Date().toISOString();
              }
              return next;
            });
          }}
          style={styles.consentRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consentRenew }}
          accessibilityLabel={t('mobile.screens.patientDetail.consentRenewA11y')}
        >
          <View
            style={[
              styles.checkbox,
              {
                borderColor: theme.colors.border,
                backgroundColor: consentRenew ? theme.colors.primary : theme.colors.surface,
              },
            ]}
          >
            {consentRenew ? (
              <Text style={{ color: theme.colors.primaryText, fontSize: 12 }}>✓</Text>
            ) : null}
          </View>
          <Text style={[styles.consentText, { color: theme.colors.text }]}>
            {t('mobile.screens.patientDetail.consentRenewLabel')}
          </Text>
        </Pressable>
      ) : null}
      </View>
      <View style={styles.actions}>
        {!isEditing ? (
          <Pressable
            onPress={handleStartEdit}
            style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.patientDetail.editA11y')}
          >
            <Text style={[styles.primaryButtonText, { color: theme.colors.primaryText }]}>
              {t('mobile.screens.patientDetail.edit')}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.editActions}>
            <Pressable
              onPress={handleCancelEdit}
              style={[styles.secondaryButton, { borderColor: theme.colors.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.patientDetail.cancelEditA11y')}
            >
              <Text style={[styles.secondaryButtonText, { color: theme.colors.text }]}>
                {t('common.cancel')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSave()}
              disabled={isSaving}
              style={[
                styles.primaryButton,
                styles.saveInline,
                {
                  backgroundColor: theme.colors.primary,
                  opacity: isSaving ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.patientDetail.saveChangesA11y')}
            >
              {isSaving ? (
                <ActivityIndicator color={theme.colors.primaryText} />
              ) : (
                <Text style={[styles.primaryButtonText, { color: theme.colors.primaryText }]}>
                  {t('common.save')}
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </View>
      <Pressable
        onPress={handleConfirmDelete}
        style={[styles.deleteButton, { borderColor: theme.colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={t('mobile.screens.patientDetail.deleteA11y')}
      >
        <Text style={styles.deleteButtonText}>{t('mobile.screens.patientDetail.deletePatient')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  heroCard: {
    marginBottom: 16,
  },
  heroKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  heroName: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  formCard: {
    marginBottom: 8,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13,
    marginTop: 12,
    marginBottom: 4,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  notesInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  readOnlyLine: {
    fontSize: 16,
    paddingVertical: 8,
  },
  hint: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 16,
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  consentText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    marginTop: 24,
  },
  editActions: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  primaryButton: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveInline: {
    flex: 1,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  deleteButton: {
    marginTop: 28,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#c62828',
  },
});
