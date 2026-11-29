export function passwordWarnings(password) {
  return [
    password.length < 7 && "Password must contain at least 7 characters.",
    password.length > 128 && "Password must contain no more than 128 characters.",
    /\s/.test(password) && "Password must not contain whitespace.",
    !/[A-Z]/.test(password) && "Password must include a capital letter.",
    !/[0-9]/.test(password) && "Password must include a number.",
    !/[^A-Za-z0-9\s]/.test(password) && "Password must include a special character.",
  ].filter(Boolean);
}
