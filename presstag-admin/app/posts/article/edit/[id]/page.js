///posts/article/edit/[id]/page.js | Main page component for creating and editing articles in the PressTag CMS admin panel. Handles form state, API interactions, auto-saving, SEO analysis, and media management.
'use client';

import { useRouter, useParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { ArrowLeft, ChevronDown, CheckCircle2, XCircle, AlertCircle, X, Wand2, Upload, Maximize2, Minimize2 } from 'lucide-react';
import PhoneEditorBar from '../../../../../components/phone/PhoneEditorBar';
import PhoneDraftGuard from '../../../../../components/phone/PhoneDraftGuard';
import { withPhoneEditor } from '../../../../../lib/useIsPhone';
import { EDITOR_MEDIA_STYLE } from '../../../../../lib/editorContentStyle';
import { getTenantId, posts } from '../../../../../lib/api';
import { useUser } from '../../../../context/UserContext';
import { useTheme } from '../../../../context/ThemeContext';
import { canPublishPost, normalizeRole } from '../../../../../utils/permissions';
import MediaImagesSelector from '../../../../media/MediaImagesSelector'; // Ensure this is imported if not already
import { countInternalExternalLinks } from '../../../../../utils/linkAnalysis';
import { includesNormalized, keywordDensity, slugifyForMatch } from '../../../../../utils/seoMatch';
import { isSlugLocked, isCustomSlug, PUBLISHED_SLUG_NOTE } from '../../../../../utils/postSlug';
import ExcludeFromHomepageToggle from '../../../../../components/ExcludeFromHomepageToggle';
import SponsoredPostToggle from '../../../../../components/SponsoredPostToggle';
import ReadAlsoPicker, { nextParagraphFor } from '../../../../../components/ReadAlsoPicker';
import LinkSuggestions from '../../../../../components/LinkSuggestions';
import { toReadAlsoItem } from '../../../../../lib/linkTools';
import setupCaptionEnter from '../../../../../lib/captionEnter';
import DistributeModal from '../../../../../components/DistributeModal';

// Load TinyMCE dynamically
const Editor = dynamic(() => import('@tinymce/tinymce-react').then(mod => mod.Editor), {
  ssr: false,
});

export default function ArticleEditorPage() {
  const [activeTab, setActiveTab] = useState('content');
  const router = useRouter();
  const params = useParams();
  const [postId, setPostId] = useState(params?.id);
  const BASE = '/api/backend';
  const [siteUrl, setSiteUrl] = useState('');
  const [showMediaSelector, setShowMediaSelector] = useState(false); // Add this for media selector
  const [generatingCaption, setGeneratingCaption] = useState(false); // AI State

  useEffect(() => {
    setPostId(params?.id);
  }, [params?.id]);

  useEffect(() => {
    const loadSiteUrl = async () => {
      try {
        const token = localStorage.getItem('token') || '';
        const res = await fetch(`${BASE}/api/layout-config`, {
          headers: { Authorization: `Bearer ${token}`, 'x-tenant-id': getTenantId() },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        setSiteUrl(data?.branding?.siteUrl || '');
      } catch {}
    };
    loadSiteUrl();
  }, [BASE]);

  // Post status and Auto-save
  const [postStatus, setPostStatus] = useState('draft');
  const [showDistribute, setShowDistribute] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const isInitialLoad = useRef(true);
  const ignoreNextFetch = useRef(false);
  const editorCallbackRef = useRef(null);

  // content fields
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [slug, setSlug] = useState('');
  // Live posts keep their URL; only a typed edit changes it (see utils/postSlug).
  const [slugLocked, setSlugLocked] = useState(false);
  const slugCustom = useRef(false);
  const slugTyped = useRef(false);
  const [featuredImage, setFeaturedImage] = useState(null); // Add featuredImage state

  // dropdown state
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);

  // properties fields
  const [publishDate, setPublishDate] = useState('');
  const [publishTime, setPublishTime] = useState('');
  const [excludeFromHomepage, setExcludeFromHomepage] = useState(false);
  const [sponsored, setSponsored] = useState(false);
  const [sponsoredLinkRel, setSponsoredLinkRel] = useState('sponsored');
  const [readAlso, setReadAlso] = useState([]);

  // Preview modal
  const [showPreview, setShowPreview] = useState(false);
  const [isWritingMode, setIsWritingMode] = useState(false);
  const [showComposerFields, setShowComposerFields] = useState(true);
  const [showSeoPanel, setShowSeoPanel] = useState(true);

  // Dropdown states for multi-select
  const [showAuthorDropdown, setShowAuthorDropdown] = useState(false);
  const [showCategoriesDropdown, setShowCategoriesDropdown] = useState(false);
  const [showTagsDropdown, setShowTagsDropdown] = useState(false);

  // Search states
  const [authorSearch, setAuthorSearch] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [tagSearch, setTagSearch] = useState('');

  const authorDropdownRef = useRef(null);
  const categoriesDropdownRef = useRef(null);
  const tagsDropdownRef = useRef(null);

  // API and loading states
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const { user } = useUser();
  const role = normalizeRole(user?.role);
  const canPublish = canPublishPost(role);
  const { isDark } = useTheme();

  // Available options
  const [availableAuthors, setAvailableAuthors] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [availableTags, setAvailableTags] = useState([]);
  const [authorsLoading, setAuthorsLoading] = useState(true);

  // Writing view: switch the editor's look and height in place, so TinyMCE is
  // not reloaded and the text, cursor and undo history stay as they are.
  const tinyEditorRef = useRef(null);
  useEffect(() => {
    const ed = tinyEditorRef.current;
    if (!ed || !ed.getBody || !ed.getBody()) return;
    ed.getBody().classList.toggle('pt-writing-view', isWritingMode);
    const box = ed.getContainer && ed.getContainer();
    if (box) {
      // Remember the editor's own height and put it back on the way out;
      // clearing it would leave the text area with no height at all.
      if (isWritingMode) {
        if (box.dataset.normalHeight === undefined) box.dataset.normalHeight = box.style.height || '';
        box.style.height = 'calc(100vh - 200px)';
      } else if (box.dataset.normalHeight !== undefined) {
        box.style.height = box.dataset.normalHeight;
        delete box.dataset.normalHeight;
      }
    }
  }, [isWritingMode]);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    if (isWritingMode) {
      document.body.style.overflow = 'hidden';
      document.body.classList.add('editor-focus-mode');
    } else {
      document.body.style.overflow = originalOverflow;
      document.body.classList.remove('editor-focus-mode');
    }
    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.classList.remove('editor-focus-mode');
    };
  }, [isWritingMode]);

  // Auto-set current date and time
  useEffect(() => {
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const timeStr = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
    setPublishDate(dateStr);
    setPublishTime(timeStr);
  }, []);

  const [author, setAuthor] = useState('');
  const [authors, setAuthors] = useState([]);
  const [editor, setEditor] = useState('');
  const [categories, setCategories] = useState([]);
  const [primaryCategory, setPrimaryCategory] = useState('');
  const [tags, setTags] = useState([]);

  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [schema, setSchema] = useState('');

  // SEO
  const [keyword, setKeyword] = useState('');
  const [seoScore, setSeoScore] = useState(0);
  const [seoChecks, setSeoChecks] = useState([]);

  // Fetch users, categories and tags from database
  useEffect(() => {
    const fetchAllData = async () => {
      try {
        setAuthorsLoading(true);
        const token = localStorage.getItem('token');
        const headers = { 'Authorization': `Bearer ${token}`, 'x-tenant-id': getTenantId() };

        // Fetch authors/users
        const usersRes = await fetch(`${BASE}/api/users`, { headers });
        if (usersRes.ok) {
          const usersData = await usersRes.json();
          const usersList = Array.isArray(usersData.users) ? usersData.users : (Array.isArray(usersData.data) ? usersData.data : (Array.isArray(usersData) ? usersData : []));
          const mappedAuthors = usersList.map(u => ({
            id: u._id,
            name: u.name,
            email: u.email
          }));
          setAvailableAuthors(mappedAuthors);
        }

        // Fetch categories
        const catRes = await fetch(`${BASE}/api/categories?withCounts=0`, { headers });
        if (catRes.ok) {
          const catData = await catRes.json();
          const categories = Array.isArray(catData.categories) ? catData.categories : (Array.isArray(catData.data) ? catData.data : (Array.isArray(catData) ? catData : []));
          setAvailableCategories(categories);
        }

        // Fetch tags
        const tagRes = await fetch(`${BASE}/api/tags?withCounts=0`, { headers });
        if (tagRes.ok) {
          const tagData = await tagRes.json();
          const tags = Array.isArray(tagData.tags) ? tagData.tags : (Array.isArray(tagData.data) ? tagData.data : (Array.isArray(tagData) ? tagData : []));
          setAvailableTags(tags);
        }
      } catch (err) {
        console.error('FetchAllData error:', err);
      } finally {
        setAuthorsLoading(false);
      }
    };

    fetchAllData();
  }, []);

  useEffect(() => {
    if (authorsLoading) return;
    if (!author) return;
    const exists = Array.isArray(availableAuthors)
      ? availableAuthors.some((a) => String(a?.id) === String(author))
      : false;
    if (exists) return;
    setAuthor('');
    setAuthors((prev) => (Array.isArray(prev) ? prev.filter((id) => String(id) !== String(author)) : []));
    setError(null);
  }, [authorsLoading, availableAuthors, author]);

  // Fetch existing post data if editing
  useEffect(() => {
    const fetchPost = async () => {
      if (ignoreNextFetch.current) {
        ignoreNextFetch.current = false;
        return;
      }
      if (postId && postId !== 'new') {
        try {
          const response = await posts.getById(postId);
          if (response && !response.error) {
            setTitle(response.title || '');
            setExcludeFromHomepage(response.excludeFromHomepage === true);
            setSponsored(response.sponsored === true);
            setSponsoredLinkRel(response.sponsoredLinkRel === 'none' ? 'none' : 'sponsored');
            setReadAlso(Array.isArray(response.readAlso) ? response.readAlso : []);
            setSummary(response.summary || response.excerpt || '');
            setContent(response.content || '');
            setSlug(response.slug || ''); setSlugLocked(isSlugLocked(response)); slugCustom.current = isCustomSlug(response);
            
            // Featured Image
            if (response.featuredImage) {
                setFeaturedImage(response.featuredImage);
            }

            // Handle Date/Time
            if (response.publishDate) {
              setPublishDate(response.publishDate);
            } else if (response.publishedAt) {
              const d = new Date(response.publishedAt);
              setPublishDate(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
              setPublishTime(d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }));
            }

            if (response.publishTime) {
              setPublishTime(response.publishTime);
            }

            // Handle Author
            if (response.author) {
              const authId = typeof response.author === 'object' 
                ? (response.author._id || response.author.id) 
                : response.author;
              setAuthor(String(authId));
            }

            if (Array.isArray(response.authors) && response.authors.length > 0) {
              const ids = response.authors
                .map((a) => (typeof a === 'object' && a !== null ? (a._id || a.id) : a))
                .filter(Boolean)
                .map((v) => String(v));
              setAuthors(ids);
            } else if (response.author) {
              const authId = typeof response.author === 'object' 
                ? (response.author._id || response.author.id) 
                : response.author;
              setAuthors(authId ? [String(authId)] : []);
            }

            if (response.editor) {
              const editorId = typeof response.editor === 'object'
                ? (response.editor._id || response.editor.id)
                : response.editor;
              setEditor(editorId ? String(editorId) : '');
            } else {
              setEditor('');
            }

            // Handle Categories
            let catIds = [];
            if (Array.isArray(response.categories)) {
                catIds = response.categories.map(c => 
                  typeof c === 'object' && c !== null ? (c._id || c.id) : c
                ).filter(Boolean);
                setCategories(catIds);
            }

            if (Array.isArray(response.primary_category) && response.primary_category.length > 0) {
              const raw = response.primary_category[0];
              const id = typeof raw === 'object' && raw !== null ? (raw._id || raw.id) : raw;
              setPrimaryCategory(id ? String(id) : '');
            } else if (response.primary_category) {
              const raw = response.primary_category;
              const id = typeof raw === 'object' && raw !== null ? (raw._id || raw.id) : raw;
              setPrimaryCategory(id ? String(id) : '');
            } else if (catIds.length > 0) {
              setPrimaryCategory(String(catIds[0]));
            }

            // Handle Tags
            if (Array.isArray(response.tags)) {
                const tagIds = response.tags.map(t => 
                  typeof t === 'object' && t !== null ? (t._id || t.id) : t
                ).filter(Boolean);
                setTags(tagIds);
            }

            setMetaTitle(response.seo?.metaTitle || response.metaTitle || '');
            setMetaDescription(response.seo?.metaDescription || response.metaDescription || '');
            setSchema(response.seo?.schema ? JSON.stringify(response.seo.schema) : '');
            setKeyword(response.seo?.focusKeyword || '');
            setPostStatus(response.status || 'draft');
            
            setTimeout(() => {
              isInitialLoad.current = false;
            }, 500);
          }
        } catch (err) {
          console.error('Error fetching post:', err);
        }
      }
    };
    fetchPost();
  }, [postId]);

  const generateCaption = async () => {
    if (!featuredImage?.url) return;
    
    setGeneratingCaption(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/backend/api/posts/generate-caption`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ imageUrl: featuredImage.url })
      });
      
      const data = await res.json();
      if (res.ok && data.caption) {
        setFeaturedImage(prev => ({ ...prev, caption: data.caption }));
      } else {
        alert('Failed to generate caption: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      console.error('Error generating caption:', err);
      alert('Error generating caption');
    } finally {
      setGeneratingCaption(false);
    }
  };

  // Auto-save & Unsaved Changes Logic
  useEffect(() => {
    if (isInitialLoad.current) {
      if (postId === 'new') {
         isInitialLoad.current = false;
      } else {
         return;
      }
    }
    setHasUnsavedChanges(true);
  }, [title, summary, content, slug, featuredImage, publishDate, publishTime, excludeFromHomepage, sponsored, sponsoredLinkRel, readAlso, author, categories, tags, metaTitle, metaDescription, keyword, schema]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (hasUnsavedChanges && !isLoading && !isAutoSaving) {
        console.log('Triggering auto-save...');
        handleSaveDraft(true);
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [hasUnsavedChanges, isLoading, isAutoSaving]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
      if (authorDropdownRef.current && !authorDropdownRef.current.contains(event.target)) {
        setShowAuthorDropdown(false);
        setAuthorSearch('');
      }
      if (categoriesDropdownRef.current && !categoriesDropdownRef.current.contains(event.target)) {
        setShowCategoriesDropdown(false);
        setCategorySearch('');
      }
      if (tagsDropdownRef.current && !tagsDropdownRef.current.contains(event.target)) {
        setShowTagsDropdown(false);
        setTagSearch('');
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Auto-generate slug from title
  useEffect(() => {
    if (slugLocked || slugCustom.current || postStatus === 'published') return;

    if (title) {
      const autoSlug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      setSlug(autoSlug);
    }
  }, [title, postStatus, slugLocked]);

  // Helper: Strip HTML tags
  const stripHtml = (html) => {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  };

  // Helper: Count words
  const countWords = (text) => {
    if (!text) return 0;
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  // Helper: Calculate readability
  const calculateReadability = (text) => {
    const words = countWords(text);
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
    const syllables = text.split(/\s+/).reduce((count, word) => {
      return count + Math.max(1, word.toLowerCase().split(/[aeiouy]+/).length - 1);
    }, 0);

    if (words === 0 || sentences === 0) return 0;

    const score = 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
    return Math.max(0, Math.min(100, score));
  };

  // Helper: Count keyword density
  const calculateKeywordDensity = (text, keyword) => {
    return keywordDensity(text, keyword);
  };

  // Helper: Check heading structure
  const checkHeadingStructure = (html) => {
    const headings = {
      h1: (html.match(/<h1/gi) || []).length,
      h2: (html.match(/<h2/gi) || []).length,
      h3: (html.match(/<h3/gi) || []).length,
    };
    return headings;
  };

  const countLinks = (html) => countInternalExternalLinks(html, siteUrl);

  // Comprehensive SEO Analysis
  useEffect(() => {
    const checks = [];
    let score = 0;
    const maxScore = 100;
    const plainContent = stripHtml(content);
    const wordCount = countWords(plainContent);
    const keywordSlug = slugifyForMatch(keyword);
    const firstParagraphText = (() => {
      try {
        const el = document.createElement('div');
        el.innerHTML = String(content || '');
        const paragraphs = Array.from(el.querySelectorAll('p'));
        const first = paragraphs
          .map((p) => String(p.textContent || '').replace(/\s+/g, ' ').trim())
          .find((t) => t.length > 0);
        return first || plainContent.substring(0, 300);
      } catch {
        return plainContent.substring(0, 300);
      }
    })();

    // 1. Focus Keyword
    if (!keyword) {
      checks.push({ status: 'error', text: 'Add a focus keyword' });
    } else {
      checks.push({ status: 'success', text: 'Focus keyword set' });
      score += 5;
    }

    // 2. Title Length
    if (title.length === 0) {
      checks.push({ status: 'error', text: 'Add a title' });
    } else if (title.length < 30) {
      checks.push({ status: 'warning', text: 'Title is too short (min 30 chars)' });
      score += 5;
    } else if (title.length > 60) {
      checks.push({ status: 'warning', text: `Title is too long (${title.length}/60 chars)` });
      score += 5;
    } else {
      checks.push({ status: 'success', text: `Title length is good (${title.length}/60 chars)` });
      score += 10;
    }

    // 3. Keyword in Title
    if (keyword && includesNormalized(title, keyword)) {
      checks.push({ status: 'success', text: 'Keyword appears in title' });
      score += 10;
    } else if (keyword) {
      checks.push({ status: 'error', text: 'Keyword not found in title' });
    }

    // 4. Meta Description Length
    if (metaDescription.length === 0) {
      checks.push({ status: 'error', text: 'Add a meta description' });
    } else if (metaDescription.length < 120) {
      checks.push({ status: 'warning', text: 'Meta description is too short (min 120 chars)' });
      score += 5;
    } else if (metaDescription.length > 160) {
      checks.push({ status: 'warning', text: `Meta description too long (${metaDescription.length}/160 chars)` });
      score += 5;
    } else {
      checks.push({ status: 'success', text: `Meta description length is good (${metaDescription.length}/160 chars)` });
      score += 10;
    }

    // 5. Keyword in Meta Description
    if (keyword && includesNormalized(metaDescription, keyword)) {
      checks.push({ status: 'success', text: 'Keyword appears in meta description' });
      score += 10;
    } else if (keyword && metaDescription) {
      checks.push({ status: 'error', text: 'Keyword not in meta description' });
    }

    // 6. Content Length
    if (wordCount === 0) {
      checks.push({ status: 'error', text: 'Add content to your article' });
    } else if (wordCount < 300) {
      checks.push({ status: 'warning', text: `Content is too short (${wordCount} words, min 300)` });
      score += 5;
    } else if (wordCount < 600) {
      checks.push({ status: 'warning', text: `Content length is acceptable (${wordCount} words)` });
      score += 7;
    } else {
      checks.push({ status: 'success', text: `Good content length (${wordCount} words)` });
      score += 10;
    }

    // 7. Keyword in First Paragraph
    if (keyword && includesNormalized(firstParagraphText, keyword)) {
      checks.push({ status: 'success', text: 'Keyword appears in first paragraph' });
      score += 8;
    } else if (keyword && plainContent) {
      checks.push({ status: 'warning', text: 'Keyword not in first paragraph' });
      score += 3;
    }

    // 8. Keyword Density
    if (keyword && plainContent) {
      const density = calculateKeywordDensity(plainContent, keyword);
      if (density < 0.5) {
        checks.push({ status: 'warning', text: `Keyword density too low (${density.toFixed(2)}%)` });
        score += 3;
      } else if (density > 2.5) {
        checks.push({ status: 'warning', text: `Keyword density too high (${density.toFixed(2)}%, may look spammy)` });
        score += 3;
      } else {
        checks.push({ status: 'success', text: `Keyword density is good (${density.toFixed(2)}%)` });
        score += 7;
      }
    }

    // 9. Readability Score
    if (plainContent) {
      const readability = calculateReadability(plainContent);
      if (readability >= 60) {
        checks.push({ status: 'success', text: `Content is easy to read (score: ${readability.toFixed(0)})` });
        score += 8;
      } else if (readability >= 30) {
        checks.push({ status: 'warning', text: `Content readability is average (score: ${readability.toFixed(0)})` });
        score += 5;
      } else {
        checks.push({ status: 'warning', text: `Content is difficult to read (score: ${readability.toFixed(0)})` });
        score += 2;
      }
    }

    // 10. Heading Structure
    const headings = checkHeadingStructure(content);
    if (headings.h1 > 1) {
      checks.push({ status: 'warning', text: `Multiple H1 tags found (${headings.h1}), use only one` });
      score += 2;
    } else if (headings.h1 === 1) {
      checks.push({ status: 'success', text: 'Proper H1 structure' });
      score += 3;
    }

    if (headings.h2 >= 2) {
      checks.push({ status: 'success', text: `Good use of H2 headings (${headings.h2})` });
      score += 4;
    } else if (headings.h2 > 0) {
      checks.push({ status: 'warning', text: 'Add more H2 headings for better structure' });
      score += 2;
    } else if (plainContent.length > 300) {
      checks.push({ status: 'error', text: 'No H2 headings found' });
    }

    // 11. Internal/External Links
    const links = countLinks(content);
    if (links.internal > 0 && links.external > 0) {
      checks.push({ status: 'success', text: `Good link structure (${links.internal} internal, ${links.external} external)` });
      score += 5;
    } else if (links.internal > 0 || links.external > 0) {
      checks.push({ status: 'warning', text: 'Add both internal and external links' });
      score += 3;
    } else if (plainContent.length > 300) {
      checks.push({ status: 'warning', text: 'No links found in content' });
    }

    // 12. URL Slug
    if (!slug) {
      checks.push({ status: 'error', text: 'Add a URL slug' });
    } else if (slug.length > 75) {
      checks.push({ status: 'warning', text: 'URL slug is too long' });
      score += 2;
    } else if (keyword && keywordSlug && String(slug || '').toLowerCase().includes(keywordSlug)) {
      checks.push({ status: 'success', text: 'Keyword appears in URL slug' });
      score += 5;
    } else if (slug) {
      checks.push({ status: 'warning', text: 'Keyword not in URL slug' });
      score += 3;
    }

    // 13. Featured Image (5 points)
    if (featuredImage?.url) {
        checks.push({ status: 'success', text: 'Featured image added' });
        score += 5;
    } else {
        checks.push({ status: 'warning', text: 'No featured image added' });
    }

    setSeoScore(Math.min(score, maxScore));
    setSeoChecks(checks);
  }, [keyword, title, summary, content, metaDescription, slug, featuredImage, siteUrl]);

  const getSEOColor = () => {
    if (seoScore < 40) return 'bg-red-400';
    if (seoScore < 70) return 'bg-yellow-400';
    return 'bg-emerald-400';
  };

  const getSEOTextColor = () => {
    if (seoScore < 40) return 'text-red-600';
    if (seoScore < 70) return 'text-yellow-600';
    return 'text-green-600';
  };

  const getSEORating = () => {
    if (seoScore < 40) return 'Poor';
    if (seoScore < 70) return 'Good';
    return 'Excellent';
  };

  const handleSaveDraft = async (isAutoSave = false) => {
    try {
      if (isAutoSave) {
        setIsAutoSaving(true);
      } else {
        setIsLoading(true);
      }
      setError(null);
      setSuccess(null);

      const shouldCreateDraftCopy = postStatus === 'published' && postId && postId !== 'new';

      const postData = {
        title,
        slug,
        ...(slugTyped.current ? { slugManuallyEdited: true } : {}),
        summary,
        content,
        type: 'article',
        status: 'draft',
        author: author || null,
        authors,
        editor: editor || null,
        categories,
        primary_category: primaryCategory ? [primaryCategory] : [],
        tags,
        seoScore,
        featuredImage,
        publishDate,
        publishTime,
        excludeFromHomepage,
        sponsored,
        sponsoredLinkRel,
        readAlso,
        ...(shouldCreateDraftCopy ? { oldId: postId } : {}),
        seo: {
          metaTitle: metaTitle || title,
          metaDescription,
          schema: schema ? JSON.parse(schema) : null,
          focusKeyword: keyword,
        },
      };

      let response;
      if (shouldCreateDraftCopy) {
        response = await posts.create(postData);
      } else if (postId && postId !== 'new') {
        response = await posts.update(postId, postData);
      } else {
        response = await posts.create(postData);
      }
      
      if (response && response.error) {
        if (!isAutoSave) setError(response.error);
      } else {
        setLastSaved(new Date());
        setHasUnsavedChanges(false);

        if (shouldCreateDraftCopy && response?._id) {
          setPostStatus('draft');
          // Don't reload the post from the server: that would undo anything typed during the save.
          ignoreNextFetch.current = true;
          setPostId(response._id);
          window.history.replaceState(null, '', `/posts/article/edit/${response._id}`);
        }
        
        if (!isAutoSave) {
          setSuccess(
            shouldCreateDraftCopy
              ? 'Published article copied to a draft. The live post remains live.'
              : (postId && postId !== 'new' ? 'Draft updated successfully!' : 'Draft saved successfully!')
          );
          setTimeout(() => router.push('/posts/drafts'), 2000);
        } else {
          if ((!postId || postId === 'new') && response._id) {
             ignoreNextFetch.current = true;
             setPostId(response._id);
             window.history.replaceState(null, '', `/posts/article/edit/${response._id}`);
          }
        }
      }
    } catch (err) {
      if (err.message === 'Session expired') {
          if (!isAutoSave) {
              alert('SESSION EXPIRED: Please copy your content immediately! Do not refresh. Log in in a new tab.');
          }
          setError('Session expired. Content saved locally only.');
          // Optionally disable auto-save to stop spamming
          setIsAutoSaving(false);
          return;
      }
      if (!isAutoSave) setError('Failed to save draft: ' + err.message);
      console.error('Save draft error:', err);
    } finally {
      setIsLoading(false);
      setIsAutoSaving(false);
    }
  };

  const handleSendForApproval = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setSuccess(null);

      const postData = {
        title,
        slug,
        ...(slugTyped.current ? { slugManuallyEdited: true } : {}),
        summary,
        content,
        type: 'article',
        status: 'pending',
        author: author || null,
        authors,
        editor: editor || null,
        categories,
        primary_category: primaryCategory ? [primaryCategory] : [],
        tags,
        seoScore,
        featuredImage,
        publishDate,
        publishTime,
        excludeFromHomepage,
        sponsored,
        sponsoredLinkRel,
        readAlso,
        seo: {
          metaTitle: metaTitle || title,
          metaDescription,
          schema: schema ? JSON.parse(schema) : null,
          focusKeyword: keyword,
        },
      };

      let response;
      if (postId && postId !== 'new') {
        response = await posts.update(postId, postData);
      } else {
        response = await posts.create(postData);
      }
      
      if (response && response.error) {
        setError(response.error);
      } else {
        setSuccess(postId ? 'Sent for approval' : 'Article sent for approval!');
        setHasUnsavedChanges(false);
        setTimeout(() => router.push('/posts'), 2000);
      }
    } catch (err) {
      setError('Failed to send for approval: ' + err.message);
      console.error('Send for approval error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePublish = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setSuccess(null);

      const now = new Date();
      const currentDate = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const currentTime = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

      const postData = {
        title,
        slug,
        ...(slugTyped.current ? { slugManuallyEdited: true } : {}),
        summary,
        content,
        type: 'article',
        status: 'published',
        notifySubscribers: true,
        notifyType: 'post_published',
        author: author || null,
        authors,
        editor: editor || null,
        categories,
        tags,
        seoScore,
        featuredImage,
        excludeFromHomepage,
        sponsored,
        sponsoredLinkRel,
        readAlso,
        publishDate: currentDate,
        publishTime: currentTime,
        publishedAt: now.toISOString(),
        seo: {
          metaTitle: metaTitle || title,
          metaDescription,
          schema: schema ? JSON.parse(schema) : null,
          focusKeyword: keyword,
        },
      };

      let response;
      if (postId && postId !== 'new') {
        response = await posts.update(postId, postData);
      } else {
        response = await posts.create(postData);
      }
      
      if (response && response.error) {
        setError(response.error);
      } else {
        setSuccess('Article published successfully!');
        setHasUnsavedChanges(false);
        setTimeout(() => router.push('/posts/published'), 2000);
      }
    } catch (err) {
      setError('Failed to publish: ' + err.message);
      console.error('Publish error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdate = async () => {
    try {
      setIsLoading(true);
      setError(null);
      setSuccess(null);

      // Get the current post to preserve publishedAt if it's already published
      let preservedPublishedAt = undefined;
      if (postId && postId !== 'new') {
        try {
          const response = await fetch(`/api/backend/api/posts/${postId}`);
          if (response.ok) {
            const currentPost = await response.json();
            preservedPublishedAt = currentPost.publishedAt;
          }
        } catch (e) {
          console.warn('Could not fetch current post to preserve publishedAt');
        }
      }

      const postData = {
        title,
        slug,
        ...(slugTyped.current ? { slugManuallyEdited: true } : {}),
        summary,
        content,
        type: 'article',
        status: 'published',
        author: author || null,
        authors,
        editor: editor || null,
        categories,
        primary_category: primaryCategory ? [primaryCategory] : [],
        tags,
        seoScore,
        featuredImage,
        publishDate,
        publishTime,
        excludeFromHomepage,
        sponsored,
        sponsoredLinkRel,
        readAlso,
        // IMPORTANT: Only include publishedAt if it existed before (preserve original publish date)
        ...(preservedPublishedAt && { publishedAt: preservedPublishedAt }),
        seo: {
          metaTitle: metaTitle || title,
          metaDescription,
          schema: schema ? JSON.parse(schema) : null,
          focusKeyword: keyword,
        },
      };

      const response = await posts.update(postId, postData);
      
      if (response && response.error) {
        setError(response.error);
      } else {
        setSuccess('Article updated successfully!');
        setHasUnsavedChanges(false);
        setTimeout(() => router.push('/posts/published'), 2000);
      }
    } catch (err) {
      setError('Failed to update video: ' + err.message);
      console.error('Update error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleCategory = (categoryId) => {
    setCategories(prev =>
      prev.includes(categoryId)
        ? prev.filter(id => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  useEffect(() => {
    if (!primaryCategory) {
      if (categories.length > 0) setPrimaryCategory(String(categories[0]));
      return;
    }
    if (!categories.includes(primaryCategory)) {
      setPrimaryCategory(categories.length > 0 ? String(categories[0]) : '');
    }
  }, [categories, primaryCategory]);

  useEffect(() => {
    if (!author) return;
    if (!authors.includes(author)) setAuthors([author, ...authors].filter((v, i, arr) => arr.indexOf(v) === i));
  }, [author, authors]);

  const toggleAuthor = (authorId) => {
    setAuthors((prev) => {
      if (prev.includes(authorId)) {
        const next = prev.filter((id) => id !== authorId);
        if (authorId === author) {
          setAuthor(next[0] ? String(next[0]) : '');
        }
        if (authorId === editor) {
          setEditor('');
        }
        return next;
      }
      const next = [...prev, authorId];
      if (!author) setAuthor(String(authorId));
      return next;
    });
  };

  useEffect(() => {
    if (editor && author && editor === author) setEditor('');
  }, [editor, author]);

  const toggleTag = (tagId) => {
    setTags(prev =>
      prev.includes(tagId)
        ? prev.filter(id => id !== tagId)
        : [...prev, tagId]
    );
  };

  const getSelectedCategoriesText = () => {
    if (categories.length === 0) return 'Select categories';
    const names = categories.map(id =>
      availableCategories.find(cat => cat._id === id || cat.id === id)?.name
    ).filter(Boolean);
    return names.join(', ');
  };

  const getSelectedTagsText = () => {
    if (tags.length === 0) return 'Select tags';
    const names = tags.map(id =>
      availableTags.find(tag => tag._id === id || tag.id === id)?.name
    ).filter(Boolean);
    return names.join(', ');
  };

  // Filter functions for search
  const filteredAuthors = Array.isArray(availableAuthors) ? availableAuthors.filter(author =>
    author?.name?.toLowerCase().includes(authorSearch.toLowerCase())
  ) : [];

  const filteredCategories = Array.isArray(availableCategories) ? availableCategories.filter(category =>
    category?.name?.toLowerCase().includes(categorySearch.toLowerCase())
  ) : [];

  const filteredTags = Array.isArray(availableTags) ? availableTags.filter(tag =>
    tag?.name?.toLowerCase().includes(tagSearch.toLowerCase())
  ) : [];

  const handleAuthorDropdownToggle = (value) => {
    setShowAuthorDropdown(value);
    if (!value) setAuthorSearch('');
  };

  const handleCategoriesDropdownToggle = (value) => {
    setShowCategoriesDropdown(value);
    if (!value) setCategorySearch('');
  };

  const handleTagsDropdownToggle = (value) => {
    setShowTagsDropdown(value);
    if (!value) setTagSearch('');
  };

  const toggleWritingMode = () => {
    setIsWritingMode((prev) => {
      const next = !prev;
      if (next) {
        setActiveTab('content');
        setShowComposerFields(false);
        setShowSeoPanel(false);
      } else {
        setShowComposerFields(true);
        setShowSeoPanel(true);
      }
      return next;
    });
  };

  const isExpandedCanvas = isWritingMode || !showComposerFields;
  const isImmersiveCanvas = isWritingMode;
  const tinyMceApiKey = process.env.NEXT_PUBLIC_TINYMCE_API_KEY || '8m2pony3qhnn3my1l3lr6czqoxm5uft2e82uymu7851l7sb6';
  const tinyMceScriptSrc = `https://cdn.tiny.cloud/1/${tinyMceApiKey}/tinymce/7/tinymce.min.js`;
  const panel = `rounded-xl shadow-sm transition-colors duration-200 ${isDark ? 'bg-gray-900 border border-white/10' : 'bg-white border border-gray-200'}`;
  const contentShell = isImmersiveCanvas
    ? 'max-w-6xl mx-auto space-y-4'
    : `${panel} p-6 space-y-6`;
  const editorFrame = isImmersiveCanvas
    ? 'pt-writing-frame'
    : `rounded-lg overflow-hidden border ${isDark ? "border-gray-600" : "border-gray-200"}`;
  const editorInit = withPhoneEditor({
    height: isImmersiveCanvas ? 1120 : isExpandedCanvas ? 880 : 720,
    min_height: isImmersiveCanvas ? 1120 : isExpandedCanvas ? 880 : 720,
    resize: isImmersiveCanvas ? false : 'vertical',
    menubar: !isImmersiveCanvas,
    // No sticky toolbar: the admin page scrolls inside <main>, not the window,
    // and TinyMCE's sticky toolbar only follows the window. It docked at the
    // top of the page and stayed there, floating over the title (placed wrong
    // too, as the panel's backdrop blur moves fixed elements). The editor has
    // a fixed height and scrolls inside, so its toolbar is always in view.
    toolbar_sticky: false,
    skin: isDark ? "oxide-dark" : "oxide",
    content_css: isDark ? "dark" : "default",
    plugins: 'link image media table lists code wordcount fullscreen',
    toolbar: isImmersiveCanvas
      ? 'blocks fontsize | bold italic | image media table link | alignleft aligncenter alignright | bullist numlist | fullscreen'
      : 'blocks fontsize | bold italic | image media table link | alignleft aligncenter alignright | bullist numlist | fullscreen',
    link_advanced_tab: true,
    link_rel_list: [
      { title: 'Do-follow', text: 'Do-follow', value: '' },
      { title: 'No-follow', text: 'No-follow', value: 'nofollow' },
      { title: 'Sponsored', text: 'Sponsored', value: 'sponsored' },
    ],
    block_formats: 'Paragraph=p;Heading 1=h1;Heading 2=h2;Heading 3=h3;Heading 4=h4;Heading 5=h5',
    content_style: 'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 16px; line-height: 1.6; } h1 { font-size: 2em; } ' +
      'body.pt-writing-view { font-family: Georgia, Cambria, "Times New Roman", Times, serif; font-size: 20px; line-height: 1.8; max-width: 860px; margin: 0 auto; padding: 24px 32px 200px; } body.pt-writing-view h1, body.pt-writing-view h2, body.pt-writing-view h3, body.pt-writing-view h4 { line-height: 1.2; margin: 1.4em 0 0.5em; } body.pt-writing-view img { max-width: 100%; height: auto; } body.pt-writing-view figure, body.pt-writing-view figure.image { display: block; max-width: 100%; margin: 1.4em 0; text-align: center; } body.pt-writing-view figure figcaption { font-size: 0.85em; font-style: italic; color: #6b7280; margin-top: 0.5em; }' + EDITOR_MEDIA_STYLE,
    image_caption: true,
    image_title: true,
    browser_spellcheck: true,
    file_picker_callback: function (callback, value, meta) {
      if (meta.filetype === 'image') {
        if (window.tinymce && window.tinymce.activeEditor) {
          window.tinymce.activeEditor.windowManager.close();
          editorCallbackRef.current = { editor: window.tinymce.activeEditor };
        } else {
          editorCallbackRef.current = callback;
        }
        setShowMediaSelector(true);
      }
    },
    setup: (editor) => setupCaptionEnter(editor),
  });

  return (
    <div className={`min-h-screen overflow-x-hidden transition-colors duration-200 max-md:pb-28 ${isImmersiveCanvas ? 'p-3 md:p-4' : ''}`}>
      {!isImmersiveCanvas && <PhoneEditorBar postId={postId} published={postStatus === 'published'} />}
      {!isImmersiveCanvas && <PhoneDraftGuard postId={postId} data={{ title, summary, content }} apply={(d) => { if (d.title != null) setTitle(d.title); if (d.summary != null) setSummary(d.summary); if (d.content != null) setContent(d.content); }} label="writing" />}
      
      {/* Top bar */}
      <div className={`flex flex-wrap items-center justify-between gap-3 ${isImmersiveCanvas ? `sticky top-0 z-30 mb-6 max-w-6xl mx-auto px-3 py-2 border-b ${isDark ? 'bg-gray-950 border-white/10' : 'bg-white border-gray-200'}` : `mb-6 p-4 max-md:mb-3 max-md:p-2 ${panel}`}`}>
        <div className="flex items-center gap-3 md:gap-4">
          <button 
            onClick={() => router.back()}
            className={`flex items-center gap-2 rounded-lg transition-colors ${isImmersiveCanvas ? 'px-2 py-2' : 'px-2 py-1'} ${isDark ? "text-gray-300 hover:text-white hover:bg-gray-700" : "text-gray-700 hover:text-black hover:bg-gray-100"}`}
          >
            <ArrowLeft size={18} />
            {!isImmersiveCanvas && <span className="font-medium">Back</span>}
          </button>
          <div>
            <div className={`${isImmersiveCanvas ? 'text-xs uppercase tracking-[0.18em]' : 'text-sm'} ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              {isImmersiveCanvas ? 'Writing view' : `${postId ? 'Edit' : 'Create'} Article`}
            </div>
            {isImmersiveCanvas && (
              <div className={`text-sm font-medium ${isDark ? "text-gray-200" : "text-slate-700"}`}>
                Only the text on screen. Use the bar at the bottom to leave.
              </div>
            )}
          </div>
        </div>

        <div data-phone-actions className={`flex flex-wrap items-center max-md:hidden ${isImmersiveCanvas ? 'gap-2' : 'gap-3'}`}>
          {(lastSaved || isAutoSaving) && (
            <span data-pa="status" className={`mr-2 hidden md:inline-block transition-opacity duration-300 ${isImmersiveCanvas ? 'text-[11px] uppercase tracking-[0.16em]' : 'text-xs'} ${isDark ? "text-gray-400" : "text-gray-500"}`}>
              {isAutoSaving ? 'Saving...' : `Saved ${lastSaved?.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`}
            </span>
          )}

          {!isImmersiveCanvas && (
            <>
              <button
                onClick={toggleWritingMode}
                className={`inline-flex items-center gap-2 rounded-lg border shadow-sm transition-colors px-4 py-2 text-sm font-semibold whitespace-nowrap ${isDark ? "border-gray-600 text-gray-200 hover:bg-gray-700" : "border-gray-200 text-gray-700 hover:bg-gray-50"}`}
              >
                {isWritingMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                {isWritingMode ? 'Exit Writing View' : 'Writing View'}
              </button>

              <button
                data-pa="preview"
                onClick={() => setShowPreview(true)}
                className={`rounded-lg border shadow-sm transition-colors px-4 py-2 text-sm font-semibold whitespace-nowrap ${isDark ? "border-gray-600 text-gray-300 hover:bg-gray-700" : "hover:bg-gray-50 text-gray-700"}`}
              >
                Preview
              </button>

              <button
                data-pa="save"
                onClick={handleSaveDraft}
                disabled={isLoading}
                className={`flex items-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed transition-colors px-4 py-2 ${isDark ? "bg-gray-700 text-gray-200 hover:bg-gray-600" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
              >
                {isLoading ? 'Saving...' : 'Save Draft'}
              </button>
            </>
          )}

          {!isImmersiveCanvas && (
            <button
              data-pa="approval"
              onClick={handleSendForApproval}
              disabled={isLoading}
              className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm border whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                backgroundColor: isDark ? "#1f2937" : "white",
                color: isDark ? "#60a5fa" : "rgb(24 94 253)",
                borderColor: isDark ? "#60a5fa" : "rgb(24 94 253)"
              }}
            >
              {isLoading ? 'Sending...' : 'Send for Approval'}
            </button>
          )}

          {canPublish ? (
            <>
              {!isImmersiveCanvas && postId && postId !== 'new' && postStatus === 'published' && (
                <button
                  type="button"
                  data-pa="distribute"
                  onClick={() => setShowDistribute(true)}
                  className={`px-4 py-2 rounded-full border text-sm ${isDark ? 'border-gray-600 text-gray-200 hover:bg-gray-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
                  title="Send a push notification, email the newsletter or share on social media"
                >
                  Push, email &amp; social
                </button>
              )}
              {!isImmersiveCanvas && postId && postId !== 'new' && (
                <button
                  data-pa="update"
                  onClick={handleUpdate}
                  disabled={isLoading}
                  className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm border whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: isDark ? "#1f2937" : "white",
                    color: isDark ? "#60a5fa" : "rgb(24 94 253)",
                    borderColor: isDark ? "#60a5fa" : "rgb(24 94 253)"
                  }}
                >
                  {isLoading ? 'Updating...' : 'Update'}
                </button>
              )}

              {!isImmersiveCanvas && (
                <button
                  data-pa="publish"
                  onClick={handlePublish}
                  disabled={isLoading}
                  className="px-4 py-2 rounded-lg text-sm font-semibold shadow-sm whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: "rgb(24 94 253)",
                    color: "white"
                  }}
                >
                  {isLoading ? 'Publishing...' : 'Publish'}
                </button>
              )}
            </>
          ) : null}
        </div>
      </div>

      {error && (
        <div className={`mb-6 p-4 rounded-lg flex items-center justify-between ${isDark ? "bg-red-900/30 border border-red-700 text-red-400" : "bg-red-50 border border-red-200 text-red-700"}`}>
          <span>{error}</span>
          <button onClick={() => setError(null)} className={`${isDark ? "text-red-400 hover:text-red-300" : "text-red-600 hover:text-red-800"}`}>
            <X size={18} />
          </button>
        </div>
      )}

      {success && (
        <div className={`mb-6 p-4 rounded-lg flex items-center justify-between ${isDark ? "bg-green-900/30 border border-green-700 text-green-400" : "bg-green-50 border border-green-200 text-green-700"}`}>
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className={`${isDark ? "text-green-400 hover:text-green-300" : "text-green-600 hover:text-green-800"}`}>
            <X size={18} />
          </button>
        </div>
      )}

      <div className={`grid grid-cols-12 ${isImmersiveCanvas ? 'gap-3 md:gap-4' : 'gap-6'} ${isWritingMode ? 'items-start' : ''}`}>
        <div className={isWritingMode || !showSeoPanel ? "col-span-12" : "col-span-12 xl:col-span-8"}>
          <div className={contentShell}> 
            {!isImmersiveCanvas && (
              <div className={`flex flex-wrap items-center justify-between gap-4 border-b pb-4 ${isDark ? "border-gray-700" : "border-gray-200"}`}>
                <div className="flex items-center gap-6">
                  <>
                    <button onClick={() => setActiveTab('content')} className={`pb-2 ${activeTab === 'content' ? 'border-b-2 border-emerald-500 font-semibold ' + (isDark ? 'text-white' : 'text-gray-900') : 'text-gray-400'}`}>Content</button>
                    <button onClick={() => setActiveTab('properties')} className={`pb-2 ${activeTab === 'properties' ? 'border-b-2 border-emerald-500 font-semibold ' + (isDark ? 'text-white' : 'text-gray-900') : 'text-gray-400'}`}>Properties</button>
                  </>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeTab === 'content' && (
                    <button
                      onClick={() => setShowComposerFields((prev) => !prev)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${isDark ? "border-gray-600 text-gray-300 hover:bg-gray-700" : "border-gray-200 text-gray-700 hover:bg-gray-50"}`}
                    >
                      {showComposerFields ? 'Hide Details' : 'Show Details'}
                    </button>
                  )}
                  <button
                    onClick={() => setShowSeoPanel((prev) => !prev)}
                    className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${isDark ? "border-gray-600 text-gray-300 hover:bg-gray-700" : "border-gray-200 text-gray-700 hover:bg-gray-50"}`}
                  >
                    {showSeoPanel ? 'Hide SEO' : 'Show SEO'}
                  </button>
                </div>
              </div>
            )}

            {/* The editor stays loaded on every tab, so its toolbar and text survive a tab switch. */}
            <div className={activeTab === 'content' ? 'space-y-6' : 'hidden'}>
                {showComposerFields && (
                  <>
                    <div>
                      <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Title</label>
                      <input
                        className={`w-full mt-2 p-3 rounded-xl border shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-200 ${isDark ? "bg-gray-800 border-white/10 text-white placeholder-gray-400" : "bg-white border-gray-200 text-gray-900"}`}
                        placeholder="Write the title..."
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                      <div className={`flex justify-between items-center mt-2 text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>
                        <div>{title.length}/60 characters</div>
                        <div className="text-xs">Preview: <span className="font-medium">{slug || 'video-url-slug'}</span></div>
                      </div>
                    </div>

                    <div>
                      <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>URL Slug</label>
                      <input
                        className={`w-full mt-2 p-3 rounded-lg border font-mono text-sm shadow-inner ${isDark ? "bg-gray-800 border-white/10 text-gray-300" : "bg-white border-gray-100 text-gray-900"}`}
                        placeholder="video-url-slug"
                        value={slug}
                        onChange={(e) => { slugTyped.current = true; slugCustom.current = true; setSlug(e.target.value); }}
                      />
                      {slugLocked && (<p className={`mt-1 text-xs ${isDark ? "text-amber-300" : "text-amber-700"}`}>{PUBLISHED_SLUG_NOTE}</p>)}
                    </div>

                    <div>
                      <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Summary</label>
                      <textarea
                        className={`w-full mt-2 p-3 rounded-xl border h-28 resize-none shadow-sm ${isDark ? "bg-gray-800 border-white/10 text-white placeholder-gray-400" : "bg-white border-gray-100 text-gray-900"}`}
                        placeholder="Short summary..."
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"} block mb-2`}>Featured Image</label>
                      {!featuredImage ? (
                        <div className={`border-2 border-dashed p-8 rounded-xl text-center hover:border-emerald-300 transition ${isDark ? "border-gray-700" : "border-gray-200"}`}>
                          <button
                            onClick={() => setShowMediaSelector(true)}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-md shadow border transition-all"
                            style={{ backgroundColor: 'rgb(24 94 253)', color: 'white', borderColor: 'rgb(24 94 253)' }}
                            onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'white'; e.currentTarget.style.color = 'rgb(24 94 253)'; e.currentTarget.style.borderColor = 'rgb(24 94 253)'; }}
                            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'rgb(24 94 253)'; e.currentTarget.style.color = 'white'; e.currentTarget.style.borderColor = 'rgb(24 94 253)'; }}
                          >
                            <Upload size={16} /> Upload / Choose from Library
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="relative rounded-xl overflow-hidden border mb-4">
                            <img src={featuredImage.url} alt={featuredImage.altText || 'Featured'} className="w-full h-48 object-cover bg-gray-50" />
                            <div className="absolute inset-0 flex items-center justify-center gap-3 opacity-0 hover:opacity-100 transition-opacity bg-black/30">
                              <button onClick={() => setShowMediaSelector(true)} className="bg-white text-gray-800 px-4 py-2 rounded-md">Change</button>
                              <button onClick={() => setFeaturedImage(null)} className="bg-red-600 text-white px-4 py-2 rounded-md">Remove</button>
                            </div>
                            <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/60 to-transparent text-white text-sm">
                              <div className="truncate">{featuredImage.name || featuredImage.fileName || 'Gallery Image'}</div>
                            </div>
                          </div>
                          <div className="mt-3">
                            <label className={`text-xs font-medium mb-1 block ${isDark ? "text-gray-400" : "text-gray-500"}`}>Image Caption</label>
                            <input
                              type="text"
                              className={`w-full p-2 text-sm rounded-lg border focus:outline-none focus:ring-1 focus:ring-blue-500 ${isDark ? "bg-gray-800 border-white/10 text-white placeholder-gray-500" : "bg-gray-50 border-gray-200 text-gray-800 placeholder-gray-400"}`}
                              placeholder="Add a caption for this image..."
                              value={featuredImage.caption || ''}
                              onChange={(e) => setFeaturedImage({ ...featuredImage, caption: e.target.value })}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}

                {isImmersiveCanvas && !showComposerFields && (
                  <textarea
                    aria-label="Title"
                    rows={2}
                    className={`block w-full max-w-[860px] mx-auto resize-none bg-transparent pt-2 font-serif text-[2.6rem] font-normal leading-tight tracking-tight focus:outline-none [field-sizing:content] ${isDark ? 'text-white placeholder-gray-600' : 'text-gray-900 placeholder-gray-300'}`}
                    placeholder="Add title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
                  />
                )}

                <div>
                  <div className={`mb-2 flex items-center justify-between gap-3 ${isImmersiveCanvas ? 'hidden' : ''}`}>
                    <label className={`text-sm font-medium block ${isDark ? "text-gray-300" : "text-gray-700"}`}>Content</label>
                    {isExpandedCanvas && (
                      <span className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>
                        {isImmersiveCanvas ? 'Immersive writing canvas' : 'Expanded writing canvas'}
                      </span>
                    )}
                  </div>
                  <div className={editorFrame}>
                    <Editor
                      apiKey={tinyMceApiKey}
                      tinymceScriptSrc={tinyMceScriptSrc}
                      value={content}
                      onEditorChange={(newValue) => setContent(newValue)}
                      onInit={(_evt, ed) => { tinyEditorRef.current = ed; }}
                      init={editorInit}
                    />
                  </div>
                </div>
              </div>

            {activeTab === 'properties' && (
              <div className="space-y-6">
                <ExcludeFromHomepageToggle checked={excludeFromHomepage} onChange={setExcludeFromHomepage} isDark={isDark} />
                <SponsoredPostToggle sponsored={sponsored} onSponsoredChange={setSponsored} linkRel={sponsoredLinkRel} onLinkRelChange={setSponsoredLinkRel} isDark={isDark} />
                <ReadAlsoPicker value={readAlso} onChange={setReadAlso} isDark={isDark} postId={postId} tags={tags} content={content} />
                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Publish Date</label>
                  <input type="date" className={`w-full mt-2 p-2 rounded-lg border ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`} value={publishDate} onChange={(e) => setPublishDate(e.target.value)} />
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Publish Time</label>
                  <input type="time" className={`w-full mt-2 p-2 rounded-lg border ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`} value={publishTime} onChange={(e) => setPublishTime(e.target.value)} />
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Author</label>
                  <div className="relative mt-2" ref={authorDropdownRef}>
                    <button type="button" onClick={() => handleAuthorDropdownToggle(!showAuthorDropdown)} className={`w-full text-left p-2 rounded-lg border flex items-center justify-between ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`}>
                      <span className={author ? (isDark ? 'text-white' : 'text-gray-900') : 'text-gray-400'}>{author ? (availableAuthors.find(a => a.id === author)?.name || 'Select Author') : 'Select Author'}</span>
                      <ChevronDown size={16} />
                    </button>

                    {showAuthorDropdown && (
                      <div className={`absolute z-10 w-full mt-2 rounded-xl shadow-lg ring-1 overflow-hidden ${isDark ? "bg-gray-800 ring-gray-700" : "bg-white ring-gray-100"}`}>
                        <div className={`p-3 border-b ${isDark ? "border-gray-700" : "border-gray-200"}`}>
                          <input type="text" placeholder="Search authors..." value={authorSearch} onChange={(e) => setAuthorSearch(e.target.value)} className={`w-full p-2 rounded-md border ${isDark ? "bg-gray-800 border-white/10 text-white placeholder-gray-400" : "bg-white border-gray-200 text-gray-900"}`} />
                        </div>
                        <div className="max-h-48 overflow-y-auto">
                          {authorsLoading ? (
                            <div className={`p-4 text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>Loading authors...</div>
                          ) : filteredAuthors.length > 0 ? filteredAuthors.map((authorOption) => (
                            <div key={authorOption.id} className={`flex items-center justify-between px-4 py-3 ${isDark ? "hover:bg-gray-700 text-gray-200" : "hover:bg-emerald-50 text-gray-900"}`}>
                              <button type="button" onClick={() => { setAuthor(String(authorOption.id)); if (!authors.includes(String(authorOption.id))) setAuthors(prev => [String(authorOption.id), ...prev].filter((v, i, arr) => arr.indexOf(v) === i)); handleAuthorDropdownToggle(false); }} className="flex-1 text-left">
                                <div className="font-medium">{authorOption.name}</div>
                                <div className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>{authorOption.email || ''}</div>
                              </button>
                              <input type="checkbox" checked={authors.includes(String(authorOption.id))} onChange={() => toggleAuthor(String(authorOption.id))} className="ml-3" />
                            </div>
                          )) : <div className={`p-4 text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>No authors found</div>}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {authors.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {authors.map((id) => {
                      const user = availableAuthors.find((u) => String(u.id) === String(id));
                      if (!user) return null;
                      const isPrimary = String(id) === String(author);
                      return (
                        <span key={user.id} className={`text-xs px-3 py-1 rounded-full flex items-center gap-2 ${isDark ? "bg-slate-700 text-slate-200" : "bg-slate-100 text-slate-700"}`}>
                          {isPrimary ? `${user.name} (Primary)` : user.name}
                          <button onClick={() => toggleAuthor(String(user.id))} className="opacity-70 hover:opacity-100">×</button>
                        </span>
                      );
                    })}
                  </div>
                )}

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Editor (optional)</label>
                  <div className="relative mt-2">
                    <select
                      value={editor}
                      onChange={(e) => setEditor(e.target.value)}
                      className={`w-full p-2 rounded-lg border ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`}
                    >
                      <option value="">Same as author</option>
                      {availableAuthors.filter((u) => String(u.id) !== String(author)).map((u) => (
                        <option key={u.id} value={String(u.id)}>{u.name}</option>
                      ))}
                    </select>
                    {editor && author && editor === author ? (
                      <div className={`mt-2 text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>Editor cleared because it matches the primary author.</div>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Categories</label>
                  <div className="relative mt-2" ref={categoriesDropdownRef}>
                    <button onClick={() => handleCategoriesDropdownToggle(!showCategoriesDropdown)} className={`w-full text-left p-2 rounded-lg border flex items-center justify-between ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`}>
                      <span className={categories.length > 0 ? (isDark ? 'text-white' : 'text-gray-900') : 'text-gray-400'}>{getSelectedCategoriesText()}</span>
                      <ChevronDown size={16} />
                    </button>
                    
                    {showCategoriesDropdown && (
                      <div className={`absolute z-10 w-full mt-2 rounded-xl shadow-lg ring-1 overflow-hidden ${isDark ? "bg-gray-800 ring-gray-700" : "bg-white ring-gray-100"}`}>
                        <div className={`p-3 border-b ${isDark ? "border-gray-700" : "border-gray-200"}`}>
                          <input type="text" placeholder="Search categories..." value={categorySearch} onChange={(e) => setCategorySearch(e.target.value)} className={`w-full p-2 rounded-md border ${isDark ? "bg-gray-800 border-white/10 text-white placeholder-gray-400" : "bg-white border-gray-200 text-gray-900"}`} />
                        </div>
                        <div className="max-h-48 overflow-y-auto">
                          {filteredCategories.length > 0 ? filteredCategories.map((category) => (
                            <label key={category._id} className={`flex items-center gap-2 px-4 py-3 cursor-pointer ${isDark ? "hover:bg-gray-700 text-gray-200" : "hover:bg-emerald-50 text-gray-900"}`}>
                              <input type="checkbox" checked={categories.includes(category._id)} onChange={() => toggleCategory(category._id)} />
                              <span>{category.name}</span>
                            </label>
                          )) : <div className={`p-4 text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>No categories found</div>}
                        </div>
                      </div>
                    )}
                  </div>

                  {categories.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {categories.map(catId => {
                        const cat = availableCategories.find(c => c._id === catId);
                        return cat ? (
                          <span key={cat._id} className={`text-xs px-3 py-1 rounded-full flex items-center gap-2 ${isDark ? "bg-emerald-900/30 text-emerald-400" : "bg-emerald-50 text-emerald-700"}`}>{cat.name}<button onClick={() => toggleCategory(catId)} className="text-emerald-600">×</button></span>
                        ) : null;
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Primary Category</label>
                  <select
                    value={primaryCategory}
                    onChange={(e) => setPrimaryCategory(e.target.value)}
                    className={`w-full mt-2 p-2 rounded-lg border ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`}
                    disabled={categories.length === 0}
                  >
                    <option value="">Select primary</option>
                    {categories.map((catId) => {
                      const cat = availableCategories.find((c) => c._id === catId);
                      if (!cat) return null;
                      return (
                        <option key={cat._id} value={String(cat._id)}>{cat.name}</option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Tags</label>
                  <div className="relative mt-2" ref={tagsDropdownRef}>
                    <button onClick={() => handleTagsDropdownToggle(!showTagsDropdown)} className={`w-full text-left p-2 rounded-lg border flex items-center justify-between ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`}>
                      <span className={tags.length > 0 ? (isDark ? 'text-white' : 'text-gray-900') : 'text-gray-400'}>{getSelectedTagsText()}</span>
                      <ChevronDown size={16} />
                    </button>

                    {showTagsDropdown && (
                      <div className={`absolute z-10 w-full mt-2 rounded-xl shadow-lg ring-1 overflow-hidden ${isDark ? "bg-gray-800 ring-gray-700" : "bg-white ring-gray-100"}`}>
                        <div className={`p-3 border-b ${isDark ? "border-gray-700" : "border-gray-200"}`}>
                          <input type="text" placeholder="Search tags..." value={tagSearch} onChange={(e) => setTagSearch(e.target.value)} className={`w-full p-2 rounded-md border ${isDark ? "bg-gray-800 border-white/10 text-white placeholder-gray-400" : "bg-white border-gray-200 text-gray-900"}`} />
                        </div>
                        <div className="max-h-48 overflow-y-auto">
                          {filteredTags.length > 0 ? filteredTags.map((tag) => (
                            <label key={tag._id} className={`flex items-center gap-2 px-4 py-3 cursor-pointer ${isDark ? "hover:bg-gray-700 text-gray-200" : "hover:bg-emerald-50 text-gray-900"}`}>
                              <input type="checkbox" checked={tags.includes(tag._id)} onChange={() => toggleTag(tag._id)} className="w-4 h-4" />
                              <span>#{tag.name}</span>
                            </label>
                          )) : <div className={`p-4 text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>No tags found</div>}
                        </div>
                      </div>
                    )}
                  </div>

                  {tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {tags.map(tagId => {
                        const tag = availableTags.find(t => t._id === tagId);
                        return tag ? (
                          <span key={tag._id} className={`text-xs px-3 py-1 rounded-full ${isDark ? "bg-gray-700 text-gray-300" : "bg-gray-100 text-gray-700"}`}>#{tag.name}<button onClick={() => toggleTag(tagId)} className="ml-2">×</button></span>
                        ) : null;
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Meta Title</label>
                  <input className={`w-full mt-2 p-2 rounded-lg border ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`} value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="Leave empty to use video title" />
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Meta Description</label>
                  <textarea className={`w-full mt-2 p-3 rounded-lg border h-24 ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} placeholder="SEO meta description..." />
                  <div className={`text-xs mt-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>{metaDescription.length}/160 characters</div>
                </div>

                <div>
                  <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Schema (JSON-LD)</label>
                  <textarea className={`w-full mt-2 p-3 rounded-lg border h-32 font-mono ${isDark ? "bg-gray-800 border-white/10 text-gray-300" : "bg-white border-gray-100 text-gray-900"}`} value={schema} onChange={(e) => setSchema(e.target.value)} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* SEO Score PANEL */}
        {showSeoPanel && (
        <>
        {isImmersiveCanvas && (
          <div
            className="fixed inset-0 z-20 bg-slate-950/10 backdrop-blur-[1px]"
            onClick={() => setShowSeoPanel(false)}
          />
        )}
        <div className={isImmersiveCanvas ? "fixed right-3 top-20 bottom-24 z-30 w-[min(400px,calc(100vw-1.5rem))] md:right-4 md:w-[380px]" : "col-span-12 xl:col-span-4"}>
          <div className={`${panel} ${isImmersiveCanvas ? 'flex h-full flex-col overflow-hidden rounded-[30px] border border-white/10 shadow-[0_24px_80px_rgba(15,23,42,0.28)]' : 'sticky top-6 p-6'}`}>
            {isImmersiveCanvas ? (
              <div className={`flex items-center justify-between border-b px-5 py-4 ${isDark ? 'border-gray-700/80 bg-gray-900/90' : 'border-slate-200/80 bg-white/90'}`}>
                <div>
                  <div className={`text-[11px] uppercase tracking-[0.18em] ${isDark ? 'text-gray-400' : 'text-slate-500'}`}>SEO Inspector</div>
                  <h2 className={`mt-1 text-base font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>SEO Analysis</h2>
                </div>
                <button
                  onClick={() => setShowSeoPanel(false)}
                  className={`rounded-full border p-2 transition-colors ${isDark ? 'border-gray-600 text-gray-300 hover:bg-gray-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <h2 className={`font-semibold text-lg mb-4 ${isDark ? "text-white" : ""}`}>SEO Analysis</h2>
            )}

            <div className={isImmersiveCanvas ? 'flex-1 overflow-y-auto px-5 py-5' : ''}>

            <div className="mb-4">
              <label className={`text-sm font-medium ${isDark ? "text-gray-300" : "text-gray-700"}`}>Focus Keyword</label>
              <input className={`w-full mt-2 p-2 rounded-lg border ${isDark ? "bg-gray-800 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900"}`} placeholder="Enter keyword" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            </div>

            <div className={`mb-6 rounded-xl p-4 shadow-inner ${isDark ? "bg-gray-700/50" : "bg-white"}`}>
              <h3 className={`font-medium text-sm mb-3 ${isDark ? "text-gray-400" : "text-gray-500"}`}>SEO Score</h3>
              <div className="flex items-center gap-4">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center ${isDark ? "bg-gray-800" : "bg-gray-100"}`}>
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center ${getSEOColor()}`}>
                    <div className="text-sm font-bold text-white">{seoScore}</div>
                  </div>
                </div>
                <div>
                  <div className={`text-sm font-semibold ${getSEOTextColor()}`}>{getSEORating()}</div>
                  <div className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>out of 100</div>
                </div>
              </div>

              <div className="mt-4">
                <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? "bg-gray-800" : "bg-gray-100"}`}>
                  <div className={`h-full ${getSEOColor()}`} style={{ width: `${seoScore}%` }} />
                </div>
              </div>
            </div>

            <div>
              <h3 className={`font-medium mb-3 ${isDark ? "text-white" : ""}`}>SEO Checklist</h3>
              <div className="space-y-3">
                {seoChecks.map((check, i) => (
                  <div key={i} className={`flex items-start gap-3 rounded-xl border p-3 ${isDark ? 'border-gray-700/70 bg-gray-800/60' : 'border-slate-200 bg-white/80'}`}>
                    {check.status === 'success' && <CheckCircle2 size={18} className="text-green-600 mt-0.5" />}
                    {check.status === 'warning' && <AlertCircle size={18} className="text-yellow-500 mt-0.5" />}
                    {check.status === 'error' && <XCircle size={18} className="text-red-600 mt-0.5" />}
                    <div className={`text-sm ${check.status === 'success' ? (isDark ? 'text-gray-300' : 'text-gray-700') : check.status === 'warning' ? (isDark ? 'text-yellow-400' : 'text-yellow-700') : (isDark ? 'text-red-400' : 'text-red-700')}`}>{check.text}</div>
                  </div>
                ))}
              </div>
            </div>

            <LinkSuggestions
              title={title}
              content={content}
              setContent={setContent}
              tags={tags}
              availableTags={availableTags}
              onAddTag={(id) => setTags((prev) => (prev.includes(id) ? prev : [...prev, id]))}
              onAddReadAlso={(p) => setReadAlso((prev) => (prev.some((i) => String(i?.post?._id) === String(p._id)) ? prev : [...prev, toReadAlsoItem(p, nextParagraphFor(prev))]))}
              readAlsoIds={readAlso.map((i) => i?.post?._id)}
              postId={postId}
              isDark={isDark}
            />
            </div>
          </div>
        </div>
        </>
        )}
      </div>

      {isImmersiveCanvas && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
          <div className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border px-3 py-2 shadow-2xl backdrop-blur-xl ${isDark ? 'border-gray-700 bg-gray-900/90 text-gray-100' : 'border-gray-200 bg-white/95 text-slate-800'}`}>
            <button
              onClick={toggleWritingMode}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${isDark ? 'border-gray-600 hover:bg-gray-800' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              <Minimize2 size={14} />
              Exit Writing View
            </button>
            <button
              onClick={() => setShowComposerFields((prev) => !prev)}
              className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${isDark ? 'border-gray-600 hover:bg-gray-800' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              {showComposerFields ? 'Hide Details' : 'Show Details'}
            </button>
            <button
              onClick={() => setShowSeoPanel((prev) => !prev)}
              className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${showSeoPanel ? (isDark ? 'border-blue-500 bg-blue-500/10 text-blue-300' : 'border-blue-300 bg-blue-50 text-blue-700') : (isDark ? 'border-gray-600 hover:bg-gray-800' : 'border-slate-200 hover:bg-slate-50')}`}
            >
              {showSeoPanel ? 'Hide SEO Score' : 'Show SEO Score'}
            </button>
            <button
              onClick={() => setShowPreview(true)}
              className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${isDark ? 'border-gray-600 hover:bg-gray-800' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              Preview
            </button>
            <button
              onClick={handleSaveDraft}
              disabled={isLoading}
              className={`rounded-full px-3 py-1.5 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isDark ? 'bg-gray-100 text-gray-900 hover:bg-white' : 'bg-slate-900 text-white hover:bg-slate-700'}`}
            >
              {isLoading ? 'Saving...' : 'Save Draft'}
            </button>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowPreview(false)} />
          <div className={`relative z-10 w-full max-w-4xl rounded-xl shadow-2xl overflow-hidden ${isDark ? "bg-gray-800 text-white" : "bg-white text-gray-900"}`}>
            <div className={`flex items-center justify-between p-4 border-b ${isDark ? "border-gray-700" : "border-gray-200"}`}>
              <h3 className="text-lg font-semibold">Article Preview</h3>
              <button onClick={() => setShowPreview(false)} className={`p-2 rounded ${isDark ? "hover:bg-gray-700" : "hover:bg-gray-100"}`}><X size={18} /></button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto">
              {featuredImage?.url && (
                <div className="mb-6 rounded-lg overflow-hidden aspect-video relative">
                    <img src={featuredImage.url} alt={featuredImage.alt || 'Featured'} className="w-full h-full object-cover" />
                    {featuredImage.caption && <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white p-2 text-sm">{featuredImage.caption}</div>}
                </div>
              )}

              <div className="mb-4">
                {categories.length > 0 && (
                  <div className="flex gap-2 mb-3">
                    {categories.map(catId => {
                      const cat = availableCategories.find(c => c._id === catId);
                      return cat ? <span key={cat._id} className={`text-xs px-2 py-1 rounded ${isDark ? "bg-emerald-900/30 text-emerald-400" : "bg-emerald-50 text-emerald-700"}`}>{cat.name}</span> : null;
                    })}
                  </div>
                )}
              </div>

              <h1 className="text-2xl font-semibold tracking-tight mb-4">{title || 'Untitled Article'}</h1>

              <div className={`flex items-center gap-4 text-sm mb-4 ${isDark ? "text-gray-400" : "text-gray-500"}`}>
                {author && <span>By {availableAuthors.find(a => a.id === author)?.name || author}</span>}
                <span>â€¢</span>
                <span>{new Date(publishDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
              </div>

              {summary && <p className={`text-lg italic mb-6 border-l-4 border-emerald-500 pl-4 ${isDark ? "text-gray-300" : "text-gray-600"}`}>{summary}</p>}

              <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: content || '<p>No content yet...</p>' }} />

              {tags.length > 0 && (
                <div className={`mt-8 pt-6 border-t ${isDark ? "border-gray-700" : "border-gray-200"}`}>
                  <p className={`text-sm font-semibold mb-2 ${isDark ? "text-gray-300" : "text-gray-600"}`}>Tags:</p>
                  <div className="flex flex-wrap gap-2">
                    {tags.map(tagId => {
                      const tag = availableTags.find(t => t._id === tagId);
                      return tag ? <span key={tag._id} className={`text-sm px-3 py-1 rounded-full ${isDark ? "bg-gray-700 text-gray-300" : "bg-gray-100 text-gray-700"}`}>#{tag.name}</span> : null;
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className={`flex justify-end gap-3 p-4 border-t ${isDark ? "bg-gray-900/50 border-gray-700" : "bg-gray-50 border-gray-200"}`}>
              <button onClick={() => setShowPreview(false)} className={`px-4 py-2 rounded-md border ${isDark ? "bg-gray-800 border-gray-700 hover:bg-gray-700" : "bg-white border-gray-200 hover:bg-gray-50"}`}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Media Selector Modal */}
      {showMediaSelector && (
        <MediaImagesSelector
          onSelect={(image) => {
            if (editorCallbackRef.current && editorCallbackRef.current.editor) {
              const captionHtml = image.caption ? `<figcaption class="absolute bottom-0 left-0 right-0 bg-black/60 text-white p-2 text-sm">${image.caption}</figcaption>` : '';
              const imgContent = `<figure class="relative rounded-lg overflow-hidden mb-6 block w-full">
                  <img src="${image.url}" alt="${image.altText || ''}" title="${image.title || ''}" class="w-full h-auto object-cover" />
                  ${captionHtml}
              </figure><p></p>`;
              editorCallbackRef.current.editor.insertContent(imgContent);
              editorCallbackRef.current = null;
            } else if (typeof editorCallbackRef.current === 'function') {
              editorCallbackRef.current(image.url, { alt: image.altText, title: image.title });
              editorCallbackRef.current = null;
            } else {
              setFeaturedImage(prev => ({ ...prev, url: image.url, alt: image.altText, credit: image.credits, caption: image.caption || '' }));
            }
            setShowMediaSelector(false);
          }}
          onClose={() => { setShowMediaSelector(false); editorCallbackRef.current = null; }}
        />
      )}
      {showDistribute ? <DistributeModal post={{ _id: postId, title }} onClose={() => setShowDistribute(false)} /> : null}
    </div>
  );
}
