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
  useColorScheme,
  View,
} from 'react-native';
import type { UpdatePatientInput } from '@practice-manager/shared';

import {
  deletePatientGdprCompliant,
  getPatientById,
  updatePatient,
} from '@/application-client/patients-gateway';
import { getAppTheme } from '../theme';

const formatConsentLabel = (iso?: string): string => {
  if (iso == null || iso.length === 0) {
    return 'Non renseigné';
  }
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
};

export default function PatientDetailScreen(): ReactElement {
  const navigation = useNavigation();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const patientId = Number(idParam);
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);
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
      Alert.alert('Erreur', 'Identifiant patient invalide.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
      return;
    }
    setIsLoading(true);
    setIsAbsent(false);
    try {
      const patient = await getPatientById(patientId);
      if (patient == null) {
        setIsAbsent(true);
        Alert.alert('Introuvable', 'Ce patient n’existe pas ou a été supprimé.', [
          { text: 'OK', onPress: () => router.back() },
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
      Alert.alert('Erreur', 'Impossible de charger la fiche.');
    } finally {
      setIsLoading(false);
    }
  }, [patientId, router]);

  useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: displayName.length > 0 ? displayName : 'Fiche patient',
    });
  }, [navigation, displayName]);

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
      Alert.alert('Champs requis', 'Prénom et nom sont obligatoires.');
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
      Alert.alert('Erreur', 'Enregistrement impossible.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = (): void => {
    Alert.alert(
      'Supprimer le patient',
      'La suppression est définitive sur cet appareil. Les factures et devis SQLite liés seront traités comme sur le bureau : séances intégrées nettoyées, puis nom anonymisé et lien patient retiré, puis suppression du patient.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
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
        Alert.alert('Erreur', 'Suppression impossible.');
        return;
      }
      router.back();
    } catch (error) {
      console.error('Patient delete failed:', error);
      Alert.alert('Erreur', 'Suppression impossible.');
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
        <Text style={{ color: theme.colors.textSecondary }}>Identifiant invalide.</Text>
      </View>
    );
  }

  if (!isLoading && isAbsent) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.textSecondary }}>Patient introuvable.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Prénom</Text>
      <TextInput
        value={firstName}
        onChangeText={setFirstName}
        editable={isEditing}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel="Prénom"
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Nom</Text>
      <TextInput
        value={lastName}
        onChangeText={setLastName}
        editable={isEditing}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel="Nom"
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Téléphone</Text>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        editable={isEditing}
        keyboardType="phone-pad"
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel="Téléphone"
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>E-mail</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        editable={isEditing}
        keyboardType="email-address"
        autoCapitalize="none"
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel="E-mail"
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Notes</Text>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        editable={isEditing}
        multiline
        style={[
          styles.input,
          styles.notesInput,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
            opacity: isEditing ? 1 : 0.85,
          },
        ]}
        accessibilityLabel="Notes"
      />
      <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
        Consentement (horodatage)
      </Text>
      <Text style={[styles.readOnlyLine, { color: theme.colors.text }]}>
        {isEditing && consentRenew
          ? `Nouveau : ${formatConsentLabel(consentPreviewRef.current)}`
          : formatConsentLabel(consentAt)}
      </Text>
      {!isEditing ? (
        <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
          Utilisez « Modifier » pour horodater un nouveau consentement si besoin.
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
          accessibilityLabel="Horodater un nouveau consentement RGPD"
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
            Enregistrer un nouveau consentement (horodatage actuel)
          </Text>
        </Pressable>
      ) : null}
      <View style={styles.actions}>
        {!isEditing ? (
          <Pressable
            onPress={handleStartEdit}
            style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Modifier le patient"
          >
            <Text style={[styles.primaryButtonText, { color: theme.colors.primaryText }]}>
              Modifier
            </Text>
          </Pressable>
        ) : (
          <View style={styles.editActions}>
            <Pressable
              onPress={handleCancelEdit}
              style={[styles.secondaryButton, { borderColor: theme.colors.border }]}
              accessibilityRole="button"
              accessibilityLabel="Annuler les modifications"
            >
              <Text style={[styles.secondaryButtonText, { color: theme.colors.text }]}>
                Annuler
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
              accessibilityLabel="Enregistrer les modifications"
            >
              {isSaving ? (
                <ActivityIndicator color={theme.colors.primaryText} />
              ) : (
                <Text style={[styles.primaryButtonText, { color: theme.colors.primaryText }]}>
                  Enregistrer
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
        accessibilityLabel="Supprimer le patient"
      >
        <Text style={styles.deleteButtonText}>Supprimer le patient</Text>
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
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
