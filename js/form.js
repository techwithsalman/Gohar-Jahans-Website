/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - FORM VALIDATION & SUBMISSION MODULE
 * Validates inputs, handles client-side submission, and displays luxury toast/alerts.
 */

document.addEventListener('DOMContentLoaded', () => {
  const forms = document.querySelectorAll('.inquiry-form');

  forms.forEach(form => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();

      const nameInput = form.querySelector('[name="name"]');
      const phoneInput = form.querySelector('[name="phone"]');
      const emailInput = form.querySelector('[name="email"]');
      const eventType = form.querySelector('[name="event_type"]');
      const eventDate = form.querySelector('[name="event_date"]');
      const message = form.querySelector('[name="message"]');
      const submitBtn = form.querySelector('button[type="submit"]');
      const alertBox = form.querySelector('.form-alert');

      // Validation
      if (!nameInput?.value.trim()) {
        showAlert(alertBox, 'Please provide your full name.', 'error');
        nameInput?.focus();
        return;
      }

      if (!phoneInput?.value.trim() || phoneInput.value.trim().length < 8) {
        showAlert(alertBox, 'Please enter a valid phone number (e.g. 0302 3925887).', 'error');
        phoneInput?.focus();
        return;
      }

      if (!emailInput?.value.trim() || !emailInput.value.includes('@')) {
        showAlert(alertBox, 'Please enter a valid email address.', 'error');
        emailInput?.focus();
        return;
      }

      if (eventDate && eventDate.hasAttribute('required') && !eventDate.value) {
        showAlert(alertBox, 'Please select a tentative event date.', 'error');
        eventDate.focus();
        return;
      }

      // Simulate submission state
      if (submitBtn) {
        const originalText = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>SENDING INQUIRY...</span>';

        setTimeout(() => {
          showAlert(
            alertBox, 
            "Thank you for your inquiry! Gohar Jahan's Event Management team will contact you within 24 hours to discuss your event.", 
            'success'
          );
          form.reset();
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }, 1200);
      }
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
