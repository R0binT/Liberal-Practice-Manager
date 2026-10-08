import { APPLICATION_LOCKED_USER_MESSAGE } from '../../adapters/security/context';
import { logger } from '../logger';

describe('logger', () => {
  const originalEnv = process.env.NODE_ENV;
  let debugSpy: jest.SpiedFunction<typeof console.debug>;
  let logSpy: jest.SpiedFunction<typeof console.log>;
  let warnSpy: jest.SpiedFunction<typeof console.warn>;
  let errorSpy: jest.SpiedFunction<typeof console.error>;

  beforeEach(() => {
    debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => undefined);
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('logs debug only in development and redacts nested PII', () => {
    process.env.NODE_ENV = 'test';
    logger.debug('hidden', { email: 'a@b.c' });
    expect(debugSpy).not.toHaveBeenCalled();

    process.env.NODE_ENV = 'development';
    const failure = new Error('inner');
    logger.debug('visible', {
      email: 'a@b.c',
      count: 0,
      note: null,
      flag: false,
      empty: '',
      tags: ['keep'],
      failure,
      nested: { firstName: 'Ada', city: 'Paris' },
    });
    const line = String(debugSpy.mock.calls[0]?.[0]);
    expect(line).toContain('[DEBUG] visible');
    expect(line).toContain('"email":"[REDACTED]"');
    expect(line).toContain('"firstName":"[REDACTED]"');
    expect(line).toContain('"city":"Paris"');
    expect(line).toContain('"count":0');
    expect(line).toContain('"tags":["keep"]');
  });

  it('logs info and warn with and without context', () => {
    logger.info('hello');
    logger.info('hello', { id: 1 });
    logger.warn('careful');
    logger.warn('careful', { phone: '0600000000' });
    expect(String(logSpy.mock.calls[0]?.[0])).toContain('[INFO] hello');
    expect(String(logSpy.mock.calls[0]?.[0])).not.toContain('{');
    expect(String(logSpy.mock.calls[1]?.[0])).toContain('"id":1');
    expect(String(warnSpy.mock.calls[1]?.[0])).toContain('"phone":"[REDACTED]"');
  });

  it('downgrades an application-locked error to debug', () => {
    process.env.NODE_ENV = 'development';
    logger.error('save', new Error(APPLICATION_LOCKED_USER_MESSAGE), { id: 2 });
    expect(errorSpy).not.toHaveBeenCalled();
    expect(String(debugSpy.mock.calls[0]?.[0])).toContain('save (application locked)');
  });

  it('logs Error details and stringifies other thrown values', () => {
    const failure = new Error('boom');
    logger.error('save', failure, { id: 3 });
    const errorLine = String(errorSpy.mock.calls[0]?.[0]);
    expect(errorLine).toContain('[ERROR] save');
    expect(errorLine).toContain('"message":"boom"');
    expect(errorLine).toContain('"name":"[REDACTED]"');

    logger.error('save', 'text');
    expect(String(errorSpy.mock.calls[1]?.[0])).toContain('"error":"text"');
    logger.error('save', 4);
    expect(String(errorSpy.mock.calls[2]?.[0])).toContain('"error":"4"');
  });
});
