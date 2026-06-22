import { Routes } from '@angular/router';
import { HomeComponent } from './components/home/home.component';
import { adminGuard } from './guards/admin.guard';
import { adminOrAssistanceGuard } from './guards/adminOrAssistance.guard';
import { assistanceGuard } from './guards/assistance.guard';
import { authGuard } from './guards/auth.guard';
import { sessionGuard } from './guards/session.guard';
import { sellerPlanGuard } from './guards/seller-plan.guard';
import { sellerSubscriptionRequiredGuard } from './guards/seller-subscription-required.guard';
import { AdminPaymentsPageComponent } from './pages/admin-payments-page/admin-payments-page.component';
import { AdminCategoriesPageComponent } from './pages/admin-categories-page/admin-categories-page.component';
import { AdminSubscriptionsPageComponent } from './pages/admin-subscriptions-page/admin-subscriptions-page.component';
import { AdminDashboardPageComponent } from './pages/admin-dashboard-page/admin-dashboard-page.component';
import { AdminUsersPageComponent } from './pages/admin-users-page/admin-users-page.component';
import { AccountAddressesPageComponent } from './pages/account-addresses-page/account-addresses-page.component';
import { AccountFavoritesPageComponent } from './pages/account-favorites-page/account-favorites-page.component';
import { AccountMessagingPageComponent } from './pages/account-messaging-page/account-messaging-page.component';
import { AccountNotificationsPageComponent } from './pages/account-notifications-page/account-notifications-page.component';
import { AccountPageComponent } from './pages/account-page/account-page.component';
import { AccountPaymentsPageComponent } from './pages/account-payments-page/account-payments-page.component';
import { AccountReviewsPageComponent } from './pages/account-reviews-page/account-reviews-page.component';
import { AccountSecurityPageComponent } from './pages/account-security-page/account-security-page.component';
import { AssistanceDashboardPageComponent } from './pages/assistance-dashboard-page/assistance-dashboard-page.component';
import { CartPageComponent } from './pages/cart-page/cart-page.component';
import { ContactPageComponent } from './pages/contact-page/contact-page.component';
import { LoginClientComponent } from './pages/login-client/login-client.component';
import { LoginSellerComponent } from './pages/login-seller/login-seller.component';
import { OrderDetailPageComponent } from './pages/order-detail-page/order-detail-page.component';
import { OrderInvoicePageComponent } from './pages/order-invoice-page/order-invoice-page.component';
import { OrdersPageComponent } from './pages/orders-page/orders-page.component';
import { PremiumSubscriptionPageComponent } from './pages/premium-subscription-page/premium-subscription-page.component';
import { ProductDetailPageComponent } from './pages/product-detail-page/product-detail-page.component';
import { SearchPageComponent } from './pages/search-page/search-page.component';
import { SellerAdsPageComponent } from './pages/seller-ads-page/seller-ads-page.component';
import { SellerDashboardPageComponent } from './pages/seller-dashboard-page/seller-dashboard-page.component';
import { SellerIndexComponent } from './pages/seller-index/seller-index.component';
import { SellerFlashSalesPageComponent } from './pages/seller-flash-sales-page/seller-flash-sales-page.component';
import { SellerOrdersPageComponent } from './pages/seller-orders-page/seller-orders-page.component';
import { SellerShopPageComponent } from './pages/seller-shop-page/seller-shop-page.component';
import { SellerSubscriptionPageComponent } from './pages/seller-subscription-page/seller-subscription-page.component';
import { ForgotPasswordComponent } from './pages/forgot-password/forgot-password.component';
import { ResetPasswordComponent } from './pages/reset-password/reset-password.component';
import { SignupClientComponent } from './pages/signup-client/signup-client.component';
import { SignupSellerComponent } from './pages/signup-seller/signup-seller.component';
import { VerifyEmailComponent } from './pages/verify-email/verify-email.component';

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    title: 'DANEBCYS - Accueil'
  },
  {
    path: 'home',
    component: HomeComponent,
    title: 'DANEBCYS - Accueil'
  },
  {
    path: 'product/:id',
    component: ProductDetailPageComponent
  },
  {
    path: 'search',
    component: SearchPageComponent
  },
  {
    path: 'boutique/:sellerId',
    component: SellerShopPageComponent,
    title: 'Boutique vendeur'
  },
  {
    path: 'login-client',
    component: LoginClientComponent
  },
  {
    path: 'login-vendeur',
    component: LoginSellerComponent
  },
  {
    path: 'forgot-password',
    component: ForgotPasswordComponent
  },
  {
    path: 'reset-password',
    component: ResetPasswordComponent
  },
  {
    path: 'signup-client',
    component: SignupClientComponent
  },
  {
    path: 'signup-vendeur',
    component: SignupSellerComponent
  },
  {
    path: 'cart',
    component: CartPageComponent
  },
  {
    path: 'contact',
    component: ContactPageComponent,
    title: 'Nous contacter'
  },
  {
    path: 'orders',
    component: OrdersPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard]
  },
  {
    path: 'orders/:id/invoice',
    component: OrderInvoicePageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Facture'
  },
  {
    path: 'orders/:id',
    component: OrderDetailPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Détail commande'
  },
  {
    path: 'account',
    component: AccountPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Votre compte'
  },
  {
    path: 'account/favorites',
    component: AccountFavoritesPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Mes favoris'
  },
  {
    path: 'account/addresses',
    component: AccountAddressesPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Adresses'
  },
  {
    path: 'account/security',
    component: AccountSecurityPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Connexion et sécurité'
  },
  {
    path: 'account/notifications',
    component: AccountNotificationsPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Mes notifications'
  },
  {
    path: 'account/messaging',
    component: AccountMessagingPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Ma messagerie'
  },
  {
    path: 'account/payments',
    component: AccountPaymentsPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Vos paiements'
  },
  {
    path: 'account/reviews',
    component: AccountReviewsPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Mes avis'
  },
  {
    path: 'verify-email',
    component: VerifyEmailComponent,
    canActivate: [sessionGuard]
  },
  {
    path: 'seller',
    component: SellerIndexComponent,
    title: 'Vendez sur DANEBCYS'
  },
  {
    path: 'seller/dashboard',
    component: SellerDashboardPageComponent,
    canActivate: [authGuard, sellerPlanGuard],
    title: 'Dashboard vendeur'
  },
  {
    path: 'seller/ads',
    component: SellerAdsPageComponent,
    canActivate: [authGuard, sellerPlanGuard],
    title: 'Mes annonces'
  },
  {
    path: 'seller/flash-sales',
    component: SellerFlashSalesPageComponent,
    canActivate: [authGuard, sellerPlanGuard],
    title: 'Ventes flash'
  },
  {
    path: 'seller/orders',
    component: SellerOrdersPageComponent,
    canActivate: [authGuard, sellerPlanGuard],
    title: 'Mes commandes'
  },
  {
    path: 'seller/subscription',
    component: SellerSubscriptionPageComponent,
    title: 'Formule vendeur'
  },
  {
    path: 'admin/dashboard',
    component: AdminDashboardPageComponent,
    canActivate: [adminGuard],
    title: 'Dashboard admin'
  },
  {
    path: 'admin/payments',
    component: AdminPaymentsPageComponent,
    canActivate: [adminGuard],
    title: 'Validation des paiements | Admin'
  },
  {
    path: 'admin/subscriptions',
    component: AdminSubscriptionsPageComponent,
    canActivate: [adminGuard],
    title: "Demandes d'abonnements | Admin"
  },
  {
    path: 'admin/categories',
    component: AdminCategoriesPageComponent,
    canActivate: [adminGuard],
    title: 'Catégories | Admin'
  },
  {
    path: 'admin/users',
    component: AdminUsersPageComponent,
    canActivate: [adminOrAssistanceGuard],
    title: 'Gestion utilisateurs | Admin'
  },
  {
    path: 'assistance/dashboard',
    component: AssistanceDashboardPageComponent,
    canActivate: [assistanceGuard],
    title: 'Dashboard assistance'
  },
  {
    path: 'account/subscription',
    component: PremiumSubscriptionPageComponent,
    canActivate: [authGuard, sellerSubscriptionRequiredGuard],
    title: 'Formules premium'
  }
];
