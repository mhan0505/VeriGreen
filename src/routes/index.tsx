import { createFileRoute } from "@tanstack/react-router";
import { ProductDesk } from "@/components/product/desk";

export const Route = createFileRoute("/")({ component: ProductDesk });
