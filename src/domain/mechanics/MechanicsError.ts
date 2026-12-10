export class MechanicsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MechanicsError';
  }
}
