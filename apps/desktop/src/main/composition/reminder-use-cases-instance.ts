import { ReminderUseCases, type ReminderEmailPort } from '@practice-manager/application';

import { emailService } from '../adapters/email/email';
import { persistence } from '../persistence';

import { auditPort } from './audit-port-instance';

const reminderEmailPort: ReminderEmailPort = {
  async sendReminderEmail(input) {
    const trimmedRecipient = input.to.trim();
    if (trimmedRecipient.length === 0) {
      return { success: false, error: 'Missing recipient email for reminder' };
    }

    const appointmentDate = new Date(input.appointmentDate).toLocaleString('fr-FR');
    const subject =
      `Rappel de rendez-vous - ${input.patientFirstName} ${input.patientLastName}`.trim();
    const body =
      `Bonjour ${input.patientFirstName},\n\n` +
      `Ceci est un rappel pour votre rendez-vous prévu le ${appointmentDate}.\n` +
      `Ce rappel a été envoyé ${input.minutesBeforeAppointment} minutes avant l'horaire.\n\n` +
      `Cordialement.`;

    return emailService.sendEmail({
      to: trimmedRecipient,
      subject,
      body,
    });
  },
};

export const reminderUseCases = new ReminderUseCases(persistence, auditPort, reminderEmailPort);
