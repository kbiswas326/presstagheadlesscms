import FeaturedHero from '../components/FeaturedHero';
import HorizontalCard from '../components/HorizontalCard';
import ResponsivePostGrid from '../components/ResponsivePostGrid';
import Sidebar from '../components/Sidebar';
import StickyRail from '../themes/StickyRail';
import { THEME_HOMES } from '../themes/homes';

const postKey = (post, i) => `${String(post?.slug || post?._id || 'post')}-${i}`;

export const renderHomeClassic = ({
  featuredPost,
  sidePosts,
  sectionsData,
  excludePostKeys,
  primaryColor,
  urlStructure,
}) => {
  const variant = 'classic';

  const ClassicSectionHeading = ({ label, viewAllUrl }) => (
    <div className="flex items-center justify-between mb-5">
      <h2 className="text-lg font-bold text-gray-900 border-l-4 pl-3" style={{ borderColor: primaryColor }}>
        {label}
      </h2>
      {viewAllUrl ? (
        <a href={viewAllUrl} className="text-sm font-medium hover:underline" style={{ color: primaryColor }}>
          View all
        </a>
      ) : null}
    </div>
  );

  return (
    <div className="bg-white min-h-screen pb-16">
      <div className="container mx-auto px-4 pt-6">
        {featuredPost ? (
          <section className="mb-12">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
              <div className="lg:col-span-2">
                <FeaturedHero post={featuredPost} urlStructure={urlStructure} />
              </div>
              <div className="lg:col-span-1 flex flex-col h-full">
                <ClassicSectionHeading label="Top Stories" />
                <div className="flex flex-col gap-4 flex-grow">
                  {(Array.isArray(sidePosts) ? sidePosts : []).map((post, i) => (
                    <HorizontalCard key={postKey(post, i)} post={post} urlStructure={urlStructure} priority={i === 0} />
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8">
            {(Array.isArray(sectionsData) ? sectionsData : []).map((section, index) => (
              <ResponsivePostGrid
                key={String(section?.name || 'section') + '-' + index}
                posts={section?.posts || []}
                sectionName={section?.name}
                primaryColor={primaryColor}
                viewAllUrl={section?.viewAllUrl}
                urlStructure={urlStructure}
                variant={variant}
              />
            ))}
          </div>
          <div className="lg:col-span-4">
            <StickyRail><Sidebar variant="homepage" excludePostKeys={excludePostKeys} /></StickyRail>
          </div>
        </div>
      </div>
    </div>
  );
};

// Classic is Sportz Point's homepage. Every other template has its own (themes/homes.jsx).
export const renderHomeByTemplate = (templateId, props) => {
  const Home = THEME_HOMES[templateId];
  if (Home) return <Home {...props} />;
  return renderHomeClassic(props);
};
