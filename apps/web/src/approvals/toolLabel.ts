/** Libellé PRODUIT d'un outil qui attend un accord (jamais son nom interne : `lokkal_session`, `pay_request`…), dans la langue de
 * l'interface. Un outil inconnu devient « une action » : un identifiant technique n'est jamais montré à la personne. */
import { tr } from "../i18n/index.js";

export function toolLabel(tool: string | null | undefined): string {
  switch ((tool ?? "").trim()) {
    case "lokkal_session":
      return tr("Session on your machine");
    case "terminal":
    case "shell":
    case "bash":
    case "run_command":
      return tr("Command on your machine");
    case "write_file":
    case "create_file":
      return tr("File write");
    case "patch":
    case "edit_file":
      return tr("File change");
    case "delete_file":
      return tr("File deletion");
    case "web_fetch":
    case "browser_navigate":
      return tr("Web page");
    case "send_email":
    case "send_mail":
    case "mail_send":
      return tr("Message send");
    case "pay_request":
      return tr("Payment");
    case "household_invite":
      return tr("Invitation to your household");
    default:
      return tr("An action");
  }
}
