export const REQUEST_TYPES = { void: 'Void sale', price: 'Correct amount' };

// Money is in centavos, same as sale.total.
export function newRequest({ sale, type, newTotal, reason, user }) {
  return {
    id: 'R' + crypto.randomUUID().slice(0, 8),
    saleId: sale.id,
    customer: sale.customer,
    type,
    currentTotal: sale.total,
    newTotal: type === 'void' ? 0 : newTotal,
    reason: reason.trim(),
    requestedBy: user.name,
    requestedById: user.id,
    requestedAt: Date.now(),
    status: 'pending', // pending | approved | rejected
  };
}

// Returns the updated sale. The original amount is always kept in originalTotal.
export function applyChange(sale, request, approver) {
  const base = {
    ...sale,
    originalTotal: sale.originalTotal ?? sale.total,
    adjustedBy: approver.name,
    adjustedAt: Date.now(),
    adjustReason: request.reason,
  };
  return request.type === 'void'
    ? { ...base, voided: true, total: 0 }
    : { ...base, total: request.newTotal };
}