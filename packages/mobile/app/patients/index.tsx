import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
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
  useColorScheme,
  View,
} from 'react-native';
import type { Patient } from '@practice-manager/shared';

import { createPatient, listPatientsPage } from '@/application-client/patients-gateway';
import { getAppTheme } from '../theme';

const SEARCH_DEBOUNCE_MS = 350;

export default function PatientsScreen(): ReactElement {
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
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);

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
          Alert.alert('Erreur', 'Impossible de charger les patients.');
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
  }, [fetchPatients]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => setIsAddOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Ajouter un patient"
          style={styles.headerButton}
        >
          <Text style={[styles.headerButtonText, { color: theme.colors.primary }]}>+</Text>
        </Pressable>
      ),
    });
  }, [navigation, theme.colors.primary]);

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      await fetchPatients();
    } catch (error) {
      console.error('Refresh failed:', error);
      Alert.alert('Erreur', 'Actualisation impossible.');
    } finally {
      setIsRefreshing(false);
    }
  }, [fetchPatients]);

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
      Alert.alert('Champs requis', 'Prénom et nom sont obligatoires.');
      return;
    }
    if (!consentChecked) {
      Alert.alert('Consentement', 'Veuillez confirmer le consentement du patient.');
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
      Alert.alert('Erreur', 'Enregistrement impossible.');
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
        placeholder="Rechercher (nom, téléphone, e-mail…)"
        placeholderTextColor={theme.colors.textSecondary}
        style={[
          styles.search,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
          },
        ]}
        accessibilityLabel="Recherche patients"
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
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Aucun patient</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
              Ajoutez un patient avec le bouton + ou modifiez la recherche.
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
              style={[
                styles.item,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.md,
                  ...theme.shadow.card,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Ouvrir la fiche de ${item.firstName} ${item.lastName}`}
            >
              <Text style={[styles.name, { color: theme.colors.text }]}>
                {item.firstName} {item.lastName}
              </Text>
              {item.phone ? (
                <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>{item.phone}</Text>
              ) : null}
              {item.email ? (
                <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>{item.email}</Text>
              ) : null}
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
          <View style={styles.modalHeader}>
            <Pressable
              onPress={handleCloseAdd}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
            >
              <Text style={{ color: theme.colors.primary, fontSize: 16 }}>Annuler</Text>
            </Pressable>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Nouveau patient</Text>
            <View style={{ width: 64 }} />
          </View>
          <View style={styles.modalBody}>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Prénom *</Text>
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
              accessibilityLabel="Prénom"
            />
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Nom *</Text>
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
              accessibilityLabel="Nom"
            />
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Téléphone</Text>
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
              accessibilityLabel="Téléphone"
            />
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>E-mail</Text>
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
              accessibilityLabel="E-mail"
            />
            <Pressable
              onPress={() => setConsentChecked((previous) => !previous)}
              style={styles.consentRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consentChecked }}
              accessibilityLabel="Consentement RGPD enregistré dans le dossier"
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
                Le patient a donné son consentement pour le traitement de ses données (RGPD).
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
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Enregistrer le patient"
            >
              {isSaving ? (
                <ActivityIndicator color={theme.colors.primaryText} />
              ) : (
                <Text style={[styles.saveButtonText, { color: theme.colors.primaryText }]}>
                  Enregistrer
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
  search: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    fontSize: 16,
  },
  headerButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 4,
  },
  headerButtonText: {
    fontSize: 28,
    fontWeight: '300',
    lineHeight: 32,
  },
  item: {
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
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
    borderWidth: 1,
    padding: 16,
    borderRadius: 14,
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
    paddingBottom: 12,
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
