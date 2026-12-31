/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - FORM VALIDATION & SUBMISSION MODULE
 * Validate the static inquiry form and prepare a draft for the visitor.
 */

document.addEventListener('DOMContentLoaded', () => {
  const forms = document.querySelectorAll('.inquiry-form');

  forms.forEach(form => {
    const alertBox = form.querySelector('.form-alert');
    form.addEventListener('input', () => {
      if (alertBox?.classList.contains('success')) {
        alertBox.replaceChildren();
        alertBox.className = 'form-alert';
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();

      const nameInput = form.querySelector('[name="name"]');
      const phoneInput = form.querySelector('[name="phone"]');
      const emailInput = form.querySelector('[name="email"]');
      const eventType = form.querySelector('[name="event_type"]');
      const eventDate = form.querySelector('[name="event_date"]');
      const message = form.querySelector('[name="message"]');

      // Validation
      if (!nameInput?.value.trim()) {
        showAlert(alertBox, 'Please provide your full name.', 'error');
        nameInput?.focus();
        return;
      }

      if (!phoneInput || phoneInput.value.replace(/\D/g, '').length < 8) {
        showAlert(alertBox, 'Please enter a valid phone number (e.g. 0302 3925887).', 'error');
        phoneInput?.focus();
        return;
      }

      if (!emailInput?.value.trim() || !emailInput.validity.valid) {
        showAlert(alertBox, 'Please enter a valid email address.', 'error');
        emailInput?.focus();
        return;
      }

      if (eventDate && eventDate.hasAttribute('required') && !eventDate.value) {
        showAlert(alertBox, 'Please select a tentative event date.', 'error');
        eventDate.focus();
        return;
      }

      // The static site has no submission endpoint. Preserve the details
      // and let the visitor review the enquiry in their own email client.
      const values = [
        ['Name', nameInput.value], ['Phone', phoneInput.value], ['Email', emailInput.value],
        ['Event', eventType?.value], ['Date', eventDate?.value], ['Message', message?.value]
      ].filter(([, value]) => value);
      const draft = values.map(([label, value]) => label + ': ' + value).join('\n');
      const address = 'goharjahanseventmanagement@gmail.com';
      const link = document.createElement('a');
      link.href = 'mailto:' + address + '?subject=Event%20inquiry&body=' + encodeURIComponent(draft);
      link.textContent = 'Open email draft';
      showAlert(alertBox, 'Your details are ready. Review and send them in your email app. ', 'success');
      alertBox?.append(link);
      link.focus({ preventScroll: true });
    });
  });

  const showAlert = (alertBox, msg, type) => {
    if (!alertBox) {
      alert(msg);
      return;
    }
    alertBox.textContent = msg;
    alertBox.className = `form-alert ${type}`;
    // Validation already focuses the invalid control. Avoid a competing scroll.
    if (type === 'success') alertBox.scrollIntoView({ block: 'nearest' });
  };
});
