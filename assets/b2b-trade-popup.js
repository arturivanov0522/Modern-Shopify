(() => {
  const popup = document.getElementById('b2b-trade-popup');
  if (!popup) return;

  const params = new URLSearchParams(window.location.search);
  const campaign = (params.get('utm_campaign') ?? '').toLowerCase();
  const shouldShow = campaign.includes('b2b') || campaign.includes('trade');
  if (!shouldShow) return;

  const loginLink = popup.querySelector('[data-b2b-trade-popup-login]');
  const closeBtn = popup.querySelector('[data-b2b-trade-popup-close]');

  if (loginLink) {
    const returnTo = encodeURIComponent(
      `${window.location.pathname}${window.location.search}`
    );
    loginLink.href = `https://2modern.com/customer_identity/login?return_to=${returnTo}`;
  }

  popup.hidden = false;

  closeBtn?.addEventListener('click', () => {
    popup.hidden = true;
  });
})();
