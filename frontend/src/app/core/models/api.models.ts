export const roleNames = ['ADMIN', 'MANAGER', 'OPERATOR', 'USER'] as const;
export type Role = typeof roleNames[number];
export type OrderStatus =
  | 'CREEE' | 'ASSIGNEE' | 'PRISE_EN_CHARGE' | 'EN_TRANSIT'
  | 'LIVREE' | 'ANNULEE' | 'ECHEC_LIVRAISON' | 'RETOURNEE';
export type OrderPriority = 'NORMALE' | 'URGENTE' | 'TRES_URGENTE';
export type DelivererStatus = 'DISPONIBLE' | 'EN_LIVRAISON' | 'INDISPONIBLE' | 'PAUSE';
export type IncidentType =
  | 'CLIENT_ABSENT' | 'ADRESSE_INCORRECTE' | 'COLIS_ENDOMMAGE'
  | 'VEHICULE_EN_PANNE' | 'REFUS_CLIENT';

export interface UpdateOrderRequest {
  adresseEnlevement: string;
  adresseLivraison: string;
  poids: number;
  volume: number;
  priorite: OrderPriority;
  distance: number;
  zone: string;
  datePrevue: string;
}

export type OrderEstimateRequest = Pick<UpdateOrderRequest, 'distance' | 'poids' | 'volume' | 'priorite'>;

export interface CreateOrderRequest extends UpdateOrderRequest {
  clientId: number;
}

export interface Order extends CreateOrderRequest {
  hasOpenIncidents?: boolean;
  id: number;
  numero: string;
  nomClient: string;
  prix: number | null;
  dateCreation: string | null;
  dateAssignation: string | null;
  datePriseEnCharge: string | null;
  dateDebutTransit: string | null;
  dateLivraisonEffective: string | null;
  statut: OrderStatus;
  livreurId: number | null;
  nomLivreur: string | null;
  enRetard: boolean;
}

export interface ClientRequest {
  nom: string;
  telephone: string;
  email?: string | null;
  adresseParDefaut?: string | null;
}

export interface Client extends ClientRequest {
  id: number;
  email: string | null;
  adresseParDefaut: string | null;
  orderCount?: number | null;
  lastOrder?: string | null;
}

export interface ClientSummary { clients: number; withOrders: number; recentClients: number; orders: number }
export interface ClientMetrics { byStatus: Partial<Record<OrderStatus, number>>; lastOrder: string | null; orderValue: number | null }
export interface ClientSearch { recherche?: string; withOrders?: boolean; withEmail?: boolean }

export interface DelivererRequest {
  nom: string;
  telephone: string;
  vehicule: string;
  zoneActivite: string;
  statut: DelivererStatus;
  capaciteMaximale: number;
}

export interface Deliverer extends Omit<DelivererRequest, "capaciteMaximale"> {
  capaciteMaximale: number | null;
  id: number;
  chargeActuelle: number;
}

export interface DelivererSummary {
  total: number;
  available: number;
  delivering: number;
  unavailable: number;
  paused: number;
}

export interface DelivererPerformance {
  byStatus: Partial<Record<OrderStatus, number>>;
  activeWeightKg: number;
  deliveredWithDates: number;
  onTime: number;
}

export interface IncidentSearch {
  reference?: string;
  type?: IncidentType;
  resolved?: boolean;
  from?: string;
  to?: string;
  orderId?: number;
  clientId?: number;
  delivererId?: number;
}

export interface IncidentSummary {
  total: number;
  open: number;
  resolved: number;
  affectedOrders: number;
  byType: Partial<Record<IncidentType, number>>;
}

export interface IncidentRequest {
  type: IncidentType;
  description?: string | null;
  resolution?: string | null;
}

export interface Incident extends IncidentRequest {
  id: number;
  date: string;
  commandeId: number;
  numeroCommande: string;
  livreurId: number | null;
  nomLivreur: string | null;
  description: string | null;
  resolution: string | null;
}

export interface DeliveryProofRequest {
  nomReceptionnaire: string;
  commentaire?: string | null;
}

export interface DeliveryProof extends DeliveryProofRequest {
  id: number;
  dateHeure: string;
  codeConfirmation: string;
  commentaire: string | null;
}

export interface Statistics {
  nombreLivraisons: number;
  tauxReussite: number;
  tauxEchec: number;
  delaiMoyenHeures: number;
  chiffreAffaires: number;
  revenuMoyenParLivraison: number;
  distanceTotaleParcourue: number;
}

export interface AuthenticatedUser {
  id: number;
  username: string;
  role: Role;
}

export type AssignmentCandidate = Pick<Deliverer, 'id' | 'nom' | 'statut' | 'zoneActivite' | 'vehicule' | 'capaciteMaximale'>;

export interface OrderSummary {
  total: number;
  pending: number;
  inProgress: number;
  delivered: number;
  assigned: number;
  moving: number;
}

export interface OrderListRequest extends PageQuery {
  delayed?: boolean;
  reference?: string;
  status?: OrderStatus;
  zone?: string;
  priority?: OrderPriority;
  plannedFrom?: string;
  plannedTo?: string;
}

export interface PageQuery {
  page?: number;
  size?: number;
  sort?: readonly string[];
}

interface SpringSort {
  sorted: boolean;
  unsorted: boolean;
  empty: boolean;
}

export interface Page<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  numberOfElements: number;
  first: boolean;
  last: boolean;
  empty: boolean;
  sort: SpringSort;
  pageable: {
    pageNumber: number;
    pageSize: number;
    offset: number;
    sort: SpringSort;
    paged: boolean;
    unpaged: boolean;
  };
}

export interface SpringApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  details: string[] | null;
}
