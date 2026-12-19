import { Button } from "../components/ui";

export function ResetBookings({
  reset,
  onClose,
  notify,
}: {
  reset: () => boolean;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  return (
    <>
      <p>
        This clears demo bookings and staff changes across all branches in this
        browser and restores the original sample queue.
      </p>
      <div className="flow-actions">
        <Button variant="secondary" onClick={onClose}>
          Keep bookings
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            notify(
              reset()
                ? "Demo bookings reset"
                : "Unable to reset browser storage",
            );
            onClose();
          }}
        >
          Reset bookings
        </Button>
      </div>
    </>
  );
}
