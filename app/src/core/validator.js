// Form validation. Each validator returns an error message or null.

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

export const rules = {
  email(value) {
    if (typeof value !== 'string' || value.length > 254 || !EMAIL_RE.test(value)) {
      return 'Enter a valid email address.';
    }
    return null;
  },
  username(value) {
    if (typeof value !== 'string' || !USERNAME_RE.test(value)) {
      return 'Username must be 3 to 20 characters: letters, digits or underscores.';
    }
    return null;
  },
  password(value) {
    if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
      return 'Password must be 8 to 128 characters.';
    }
    if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
      return 'Password needs at least one lowercase letter, one uppercase letter and one digit.';
    }
    return null;
  },
  required(value) {
    return typeof value === 'string' && value.trim() !== '' ? null : 'This field is required.';
  },
  maxLength(max) {
    return (value) => (typeof value === 'string' && value.length <= max ? null : `Must be at most ${max} characters.`);
  },
};

// validate({ email: [rules.required, rules.email] }, body) -> { valid, errors, values }
export function validate(schema, input) {
  const errors = {};
  const values = {};
  for (const [field, checks] of Object.entries(schema)) {
    const raw = input[field];
    const value = typeof raw === 'string' ? raw.trim() : raw;
    values[field] = field.toLowerCase().includes('password') ? raw : value;
    for (const check of checks) {
      const error = check(values[field]);
      if (error) {
        errors[field] = error;
        break;
      }
    }
  }
  return { valid: Object.keys(errors).length === 0, errors, values };
}
