export class AppError extends Error {
  code: string;
  params?: Record<string, string | number>;

  constructor(
    code: string,
    fallbackMessage: string,
    params?: Record<string, string | number>
  ) {
    super(fallbackMessage);
    this.name = 'AppError';
    this.code = code;
    this.params = params;
  }
}
