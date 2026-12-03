import { ConfigService } from '@nestjs/config';
import { FirebaseMessagingProvider } from './firebase-messaging.provider';

describe('FirebaseMessagingProvider', () => {
  it('gracefully disables messaging when the project is not configured', () => {
    const config = { get: jest.fn().mockReturnValue(undefined) };
    const provider = new FirebaseMessagingProvider(
      config as unknown as ConfigService,
    );
    expect(provider.messaging).toBeNull();
    expect(config.get).toHaveBeenCalledWith('FIREBASE_PROJECT_ID');
  });
});
