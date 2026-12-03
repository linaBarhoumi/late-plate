import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';

@Injectable()
export class FirebaseMessagingProvider {
  private readonly logger = new Logger(FirebaseMessagingProvider.name);
  readonly messaging: Messaging | null;

  constructor(config: ConfigService) {
    const projectId = config.get<string>('FIREBASE_PROJECT_ID')?.trim();
    if (!projectId) {
      this.messaging = null;
      this.logger.warn(
        'FCM is disabled: FIREBASE_PROJECT_ID is not configured.',
      );
      return;
    }

    try {
      const app =
        getApps().find((candidate) => candidate.name === 'late-plate-fcm') ??
        initializeApp(
          { credential: applicationDefault(), projectId },
          'late-plate-fcm',
        );
      this.messaging = getMessaging(app);
    } catch {
      this.messaging = null;
      this.logger.warn(
        'FCM is disabled: Firebase Admin credentials could not be initialized.',
      );
    }
  }
}
