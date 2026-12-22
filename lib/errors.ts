/** Someone saved the same thing since this editor loaded it; nothing was overwritten. */
export class ConflictError extends Error {
  constructor() {
    super("edited elsewhere since it was loaded");
  }
}
