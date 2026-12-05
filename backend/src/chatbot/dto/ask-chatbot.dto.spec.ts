import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AskChatbotDto } from './ask-chatbot.dto';

describe('AskChatbotDto', () => {
  async function errors(question: unknown) {
    const dto = plainToInstance(AskChatbotDto, { question });
    return validate(dto);
  }

  it('trims a non-empty question within the 500 character limit', async () => {
    const dto = plainToInstance(AskChatbotDto, { question: '  Comment réserver ?  ' });

    expect(dto.question).toBe('Comment réserver ?');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it.each(['', '   ', 'a'.repeat(501), null, 42])(
    'rejects an invalid question (%s)',
    async (question) => {
      await expect(errors(question)).resolves.not.toHaveLength(0);
    },
  );
});
