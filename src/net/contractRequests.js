// Endpoints the frontend asked for in docs/contract-requests/frontend-*.md and that are not in shared/ yet.
// Remove each one once the contract carries it (grep -rn "CONTRACT-REQUEST" src).

export const EXTRA_ENDPOINTS = Object.freeze({
  // CONTRACT-REQUEST: docs/contract-requests/frontend-business-idea.md
  chooseIdea: { method: 'POST', path: '/businesses/:id/idea' },
  // CONTRACT-REQUEST: docs/contract-requests/frontend-scooter-rental.md
  rentScooter: { method: 'POST', path: '/market/scooters/:itemId/rent' },
});
