import NavigationBar from "./header/Navbar";
import Footer from "./FooterServer";
import AdSpot from "./AdSpot";
import CookieConsentBanner from "./CookieConsentBanner";
import PushNotificationsPrompt from "./PushNotificationsPrompt";
import NewsletterPopup from "./NewsletterPopup";
import IosPushHint from "./IosPushHint";
import { resolveTemplateId } from "../lib/templates";

export default function LayoutClient({ children, config, templateId: templateIdProp }) {
  // Config.navbar can be an array (new) or object (old)
  let navbar = [];
  let branding = config?.branding || {};
  // The layout passes the template in use (it honours a ?tpl= preview).
  const templateId = resolveTemplateId(templateIdProp || branding?.templateId);

  if (Array.isArray(config?.navbar)) {
      navbar = config.navbar;
  } else if (config?.navbar?.items) {
      // If it was the object structure with items array
      navbar = config.navbar.items.map(item => {
          if (typeof item === 'string') return { label: item, slug: `/${item.toLowerCase()}` };
          return item;
      });
  } else {
      // Fallback
      navbar = [
        { label: 'Home', slug: '/' },
        { label: 'Cricket', slug: '/category/cricket' },
        { label: 'Football', slug: '/category/football' }
      ];
  }

  return (
    <>
      <AdSpot position="header_top" />
      <NavigationBar
        navigationItems={navbar}
        top_nav={null}
        after_nav={null}
        branding={branding}
        templateId={templateId}
      />
      <AdSpot position="header_bottom" />
      <main className="container mx-auto px-4 lg:px-8 mb-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-12 col-span-1 mt-7">{children}</div>
        </div>
      </main>
      <AdSpot position="footer_top" />
      <Footer config={config} templateId={templateId} />
      <AdSpot position="footer_bottom" />
      <CookieConsentBanner />
      <NewsletterPopup />
      <PushNotificationsPrompt />
      <IosPushHint />
    </>
  );
}
