import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getPractitioner, updatePractitioner } from '@/application-client/practitioner-gateway';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';
import type { AppTheme } from '../../theme';

export default function PractitionerScreen(): ReactElement {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [siret, setSiret] = useState('');
  const [adeli, setAdeli] = useState('');

  const load = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const row = await getPractitioner();
      if (row != null) {
        setName(row.name ?? '');
        setTitle(row.title ?? '');
        setAddress(row.address ?? '');
        setCity(row.city ?? '');
        setPostalCode(row.postalCode ?? '');
        setPhone(row.phone ?? '');
        setEmail(row.email ?? '');
        setSiret(row.siret ?? '');
        setAdeli(row.adeli ?? '');
      }
    } catch (error) {
      console.error('Failed to load practitioner:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.practitioner.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (): Promise<void> => {
    setIsSaving(true);
    try {
      await updatePractitioner({
        name: name.trim() || undefined,
        title: title.trim() || undefined,
        address: address.trim() || undefined,
        city: city.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        siret: siret.trim() || undefined,
        adeli: adeli.trim() || undefined,
      });
      Alert.alert(t('practitioner.autoSaveSaved'), t('practitioner.saveSuccess'));
    } catch (error) {
      console.error('Failed to save practitioner:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[getListCardStyle(theme, false), styles.intro]}>
          <Text style={[styles.introKicker, { color: theme.colors.textTertiary }]}>
            {t('mobile.screens.practitioner.introKicker')}
          </Text>
          <Text style={[styles.introTitle, { color: theme.colors.text }]}>
            {t('mobile.screens.practitioner.introTitle')}
          </Text>
          <Text style={[styles.introBody, { color: theme.colors.textSecondary }]}>
            {t('mobile.screens.practitioner.introBody')}
          </Text>
        </View>
        <Field label={t('practitioner.fullName')} theme={theme} value={name} onChangeText={setName} />
        <Field
          label={t('practitioner.professionalTitle')}
          theme={theme}
          value={title}
          onChangeText={setTitle}
        />
        <Field label={t('practitioner.address')} theme={theme} value={address} onChangeText={setAddress} />
        <Field label={t('practitioner.city')} theme={theme} value={city} onChangeText={setCity} />
        <Field
          label={t('practitioner.postalCode')}
          theme={theme}
          value={postalCode}
          onChangeText={setPostalCode}
        />
        <Field
          label={t('practitioner.phone')}
          theme={theme}
          value={phone}
          onChangeText={setPhone}
          keyboard="phone-pad"
        />
        <Field
          label={t('practitioner.email')}
          theme={theme}
          value={email}
          onChangeText={setEmail}
          keyboard="email-address"
        />
        <Field label={t('practitioner.siret')} theme={theme} value={siret} onChangeText={setSiret} />
        <Field label={t('practitioner.adeli')} theme={theme} value={adeli} onChangeText={setAdeli} />
        <Pressable
          onPress={() => void handleSave()}
          disabled={isSaving}
          style={[
            styles.save,
            { backgroundColor: theme.colors.primary, opacity: isSaving ? 0.65 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.practitioner.saveA11y')}
        >
          {isSaving ? (
            <ActivityIndicator color={theme.colors.primaryText} />
          ) : (
            <Text style={[styles.saveText, { color: theme.colors.primaryText }]}>
              {t('practitioner.saveInfo')}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type FieldProps = Readonly<{
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  theme: AppTheme;
  keyboard?: 'default' | 'email-address' | 'phone-pad';
}>;

const Field = (props: FieldProps): ReactElement => (
  <View style={styles.fieldBlock}>
    <Text style={[styles.fieldLabel, { color: props.theme.colors.textSecondary }]}>{props.label}</Text>
    <TextInput
      value={props.value}
      onChangeText={props.onChangeText}
      keyboardType={props.keyboard ?? 'default'}
      autoCapitalize={props.keyboard === 'email-address' ? 'none' : 'sentences'}
      style={[
        styles.input,
        {
          backgroundColor: props.theme.colors.surfaceMuted,
          borderColor: props.theme.colors.borderSubtle,
          color: props.theme.colors.text,
        },
      ]}
      accessibilityLabel={props.label}
    />
  </View>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    padding: 16,
    paddingBottom: 32,
  },
  intro: {
    marginBottom: 20,
  },
  introKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  introTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 8,
  },
  introBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldBlock: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    marginBottom: 6,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  save: {
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  saveText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
