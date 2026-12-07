import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TransferDetailModal } from "@/components/transfers/TransferDetailModal";

export default function TransferDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  const handleClose = () => {
    setOpen(false);
    navigate("/inventory/transfers");
  };

  return (
    <div className="container mx-auto p-6">
      <div className="mb-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/inventory/transfers">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver al historial
          </Link>
        </Button>
      </div>
      {id && <TransferDetailModal transferId={open ? id : null} onClose={handleClose} />}
    </div>
  );
}
