const normalizeEmail = (email?: string) =>
  typeof email === 'string' ? email.trim().toLowerCase() : email;

export default normalizeEmail;
