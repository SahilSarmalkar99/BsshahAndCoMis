/** Google-Forms-style inline validation for native required fields. */
export function validateRequiredFields(event) {
  const form = event.currentTarget;
  const controls = [...form.querySelectorAll('input, select, textarea')].filter((el) =>
    !el.disabled && el.willValidate && el.required
  );
  controls.forEach((el) => {
    const valid = el.checkValidity();
    el.classList.toggle('field-invalid', !valid);
    el.setAttribute('aria-invalid', valid ? 'false' : 'true');
    const field = el.closest('.form-field, label, .timesheet-form-meta > label, .form-field-wrap') || el.parentElement;
    let message = field?.querySelector(':scope > .field-error-message');
    if (!valid) {
      if (!message) {
        message = document.createElement('span');
        message.className = 'field-error-message';
        message.setAttribute('role', 'alert');
        field?.appendChild(message);
      }
      message.textContent = el.validity.valueMissing ? 'This field is required.' : (el.validationMessage || 'Please enter a valid value.');
    } else if (message) message.remove();
  });
  const firstInvalid = controls.find((el) => !el.checkValidity());
  if (firstInvalid) {
    event.preventDefault();
    event.stopPropagation();
    firstInvalid.focus({ preventScroll: true });
    firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    firstInvalid.closest('.form-field, label, .timesheet-form-meta > label')?.classList.add('has-field-error');
    return false;
  }
  form.classList.remove('validation-attempted');
  return true;
}

export function clearFieldValidation(event) {
  const el = event.target;
  if (!el?.matches?.('input, select, textarea')) return;
  if (el.checkValidity()) {
    el.classList.remove('field-invalid');
    el.setAttribute('aria-invalid', 'false');
    const field = el.closest('.form-field, label, .timesheet-form-meta > label, .form-field-wrap') || el.parentElement;
    field?.querySelector(':scope > .field-error-message')?.remove();
    field?.classList.remove('has-field-error');
  }
}
