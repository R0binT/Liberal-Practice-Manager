import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Patient } from '@practice-manager/shared';

import { createPatient, listPatientsPage } from '@/application-client/patients-gateway';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle, getModalHeaderStyle, getSearchFieldStyle } from '../../theme-styles';

const SEARCH_DEBOUNCE_MS = 350;

export default function PatientsScreen(): ReactElement {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const router = useRouter();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const isFirstLoadRef = useRef(true);
  const theme = useAppTheme();

  const fetchPatients = useCallback(async (): Promise<void> => {
    const page = await listPatientsPage({
      searchQuery: debouncedSearch,
      sortBy: 'lastname-asc',
      page: 0,
      pageSize: 200,
    });
    setPatients(page.patients);
  }, [debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      try {
        await fetchPatients();
        if (!cancelled && isFirstLoadRef.current) {
          isFirstLoadRef.current = false;
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to load patients:', error);
          Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.loadPatients'));
          if (isFirstLoadRef.current) {
            isFirstLoadRef.current = false;
            setIsLoading(false);
          }
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [fetchPatients, t]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => setIsAddOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('patients.newPatient')}
          style={[
            styles.headerFab,
            {
              backgroundColor: theme.colors.primarySurface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text style={[styles.headerFabText, { color: theme.colors.primary }]}>+</Text>
        </Pressable>
      ),
    });
  }, [navigation, t, theme.colors.border, theme.colors.primary, theme.colors.primarySurface]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchPatients();
    } catch (error) {
      console.error('Refresh failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.refreshFailed'));
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchPatients, t]);

  const handleCloseAdd = (): void => {
    setIsAddOpen(false);
    setFirstName('');
    setLastName('');
    setPhone('');
    setEmail('');
    setConsentChecked(false);
    setIsSaving(false);
  };

  const handleSavePatient = async (): Promise<void> => {
    const fn = firstName.trim();
    const ln = lastName.trim();
    if (fn.length === 0 || ln.length === 0) {
      Alert.alert(
        t('mobile.screens.validation.requiredNameTitle'),
        t('mobile.screens.validation.requiredNameBody')
      );
      return;
    }
    if (!consentChecked) {
      Alert.alert(t('mobile.screens.validation.consentTitle'), t('mobile.screens.validation.consentBody'));
      return;
    }
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      await createPatient({
        firstName: fn,
        lastName: ln,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        consentGivenAt: now,
      });
      handleCloseAdd();
      await fetchPatients();
    } catch (error) {
      console.error('Create patient failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('patients.saveError'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && patients.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <TextInput
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('patients.searchPlaceholder')}
        placeholderTextColor={theme.colors.textTertiary}
        style={[getSearchFieldStyle(theme), { marginBottom: theme.spacing.md }]}
        accessibilityLabel={t('mobile.screens.patientsList.searchA11y')}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FlatList
        data={patients}
        keyExtractor={(item) => (item.id ?? 0).toString()}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={
          <View
            style={[
              styles.emptyWrap,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>{t('patients.noPatients')}</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.patientsList.hintEmpty')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const patientId = item.id;
          return (
            <Pressable
              onPress={() => {
                if (patientId == null) {
                  return;
                }
                router.push(`/patients/${patientId}`);
              }}
              disabled={patientId == null}
              style={({ pressed }) => [getListCardStyle(theme, pressed), styles.itemRow]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.patientsList.openSheetA11y', {
                name: `${item.firstName} ${item.lastName}`,
              })}
            >
              <View style={styles.itemTextCol}>
                <Text style={[styles.name, { color: theme.colors.text }]}>
                  {item.firstName} {item.lastName}
                </Text>
                {item.phone ? (
                  <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>{item.phone}</Text>
                ) : null}
                {item.email ? (
                  <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>{item.email}</Text>
                ) : null}
              </View>
              <Text style={[styles.rowChevron, { color: theme.colors.textTertiary }]}>›</Text>
            </Pressable>
          );
        }}
        contentContainerStyle={
          patients.length === 0 ? styles.listEmptyContainer : styles.listContainer
        }
      />

      <Modal
        visible={isAddOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseAdd}
      >
        <KeyboardAvoidingView
          style={[styles.modalRoot, { backgroundColor: theme.colors.background }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalHeader, getModalHeaderStyle(theme)]}>
            <Pressable
              onPress={handleCloseAdd}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Text style={{ color: theme.colors.primary, fontSize: 16, fontWeight: '600' }}>
                {t('common.cancel')}
              </Text>
            </Pressable>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              {t('mobile.screens.patientsList.modalTitle')}
            </Text>
            <View style={{ width: 64 }} />
          </View>
          <View style={styles.modalBody}>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.patientsList.firstNameRequired')}
            </Text>
            <TextInput
              value={firstName}
              onChangeText={setFirstName}
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                },
              ]}
              accessibilityLabel={t('patients.firstName')}
            />
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.patientsList.lastNameRequired')}
            </Text>
            <TextInput
              value={lastName}
              onChangeText={setLastName}
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                },
              ]}
              accessibilityLabel={t('patients.lastName')}
            />
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('patients.phone')}</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                },
              ]}
              accessibilityLabel={t('patients.phone')}
            />
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              {t('mobile.screens.patientsList.emailLabel')}
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                },
              ]}
              accessibilityLabel={t('patients.email')}
            />
            <Pressable
              onPress={() => setConsentChecked((previous) => !previous)}
              style={styles.consentRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consentChecked }}
              accessibilityLabel={t('mobile.screens.patientsList.consentA11y')}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: theme.colors.border,
                    backgroundColor: consentChecked ? theme.colors.primary : theme.colors.surface,
                  },
                ]}
              >
                {consentChecked ? (
                  <Text style={{ color: theme.colors.primaryText, fontSize: 12 }}>✓</Text>
                ) : null}
              </View>
              <Text style={[styles.consentText, { color: theme.colors.text }]}>
                {t('mobile.screens.patientsList.consentGdpr')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSavePatient()}
              disabled={isSaving}
              style={[
                styles.saveButton,
                {
                  backgroundColor: theme.colors.primary,
                  opacity: isSaving ? 0.6 : 1,
                  borderRadius: theme.radius.lg,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.screens.patientsList.savePatientA11y')}
            >
              {isSaving ? (
                <ActivityIndicator color={theme.colors.primaryText} />
              ) : (
                <Text style={[styles.saveButtonText, { color: theme.colors.primaryText }]}>
                  {t('common.save')}
                </Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerFab: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  headerFabText: {
    fontSize: 24,
    fontWeight: '400',
    lineHeight: 28,
    marginTop: -1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  itemTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowChevron: {
    fontSize: 22,
    fontWeight: '300',
    marginLeft: 8,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  meta: {
    fontSize: 14,
    marginTop: 4,
  },
  listContainer: {
    paddingBottom: 16,
  },
  listEmptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 16,
  },
  emptyWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    borderRadius: 16,
  },
  emptyTitle: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  emptySubtitle: {
    textAlign: 'center',
    fontSize: 14,
  },
  modalRoot: {
    flex: 1,
    paddingTop: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  modalBody: {
    paddingHorizontal: 16,
    gap: 8,
  },
  label: {
    fontSize: 13,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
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
  saveButton: {
    marginTop: 24,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
