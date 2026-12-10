import type { Metadata } from "next";
import { OrdersPage } from "@/components/orders-page";

export const metadata: Metadata = { title: "Pedidos de venda" };

export default function Page() {
  return <OrdersPage />;
}
