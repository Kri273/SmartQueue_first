export const serviceColors = [
  "#2663eb",
  "#216b53",
  "#6553a3",
  "#c66b27",
  "#d54f67",
  "#078a8c",
  "#7b5b3e",
  "#bf4a9b",
  "#688a2f",
  "#58677f",
  "#d18b16",
  "#3c78a8",
];

export const bookingStatuses = ["PENDING", "CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"];

export function getBookingCustomerName(booking, removedLabel) {
  return booking.customerName ?? booking.customer?.name ?? removedLabel;
}

export function toCalendarEvent(booking, index, removedLabel) {
  const color = booking.service?.color || serviceColors[index % serviceColors.length];

  return {
    id: booking.id,
    title: getBookingCustomerName(booking, removedLabel),
    start: new Date(booking.startAt),
    end: new Date(booking.endAt),
    color,
    description: `${booking.serviceName} · ${booking.employee.name}`,
    location: booking.businessName,
    draggable: false,
    resizable: false,
  };
}
