import { redactSensitive } from './log-redaction';

describe('redaksi log aman (BSD-90)', () => {
  it('menyembunyikan email, telepon, token, dan kredensial', () => {
    const result = redactSensitive(
      'Gagal untuk nasabah@contoh.test (081234567890) Bearer eyJhbGciOi.password: rahasia123',
    );

    expect(result).not.toContain('nasabah@contoh.test');
    expect(result).not.toContain('081234567890');
    expect(result).not.toContain('rahasia123');
    expect(result).toContain('[email]');
    expect(result).toContain('[nomor]');
    expect(result).toContain('[redacted]');
  });

  it('membatasi panjang log dan tetap menangani nilai bukan teks', () => {
    expect(redactSensitive({ accountNumber: '1234567890' })).toContain('[redacted]');
    expect(redactSensitive('x'.repeat(2000))).toHaveLength(800);
  });
});
