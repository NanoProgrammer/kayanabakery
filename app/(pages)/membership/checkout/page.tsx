import { redirect } from "next/navigation";

/**
 * YA NO SE VENDEN MEMBRESÍAS.
 *
 * Los niveles del Karyana Club se ganan comprando. La ruta se queda para
 * que un enlace viejo (un correo, un marcador) llegue a la explicación del
 * Club y no a un formulario de tarjeta ni a un 404.
 */
export default function MembershipCheckoutPage() {
  redirect("/memberships");
}
