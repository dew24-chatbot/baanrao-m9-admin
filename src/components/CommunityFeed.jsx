import React, { useEffect, useMemo, useState } from 'react';
import { Heart, MessageSquare, Trash2, ImagePlus, Send, CornerDownRight } from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';

const TAGS = ['ทั้งหมด', 'ข่าวสาร', 'แจ้งเตือน', 'พูดคุย', 'ของหาย'];

export default function CommunityFeed() {
  const [posts, setPosts] = useState([]);
  const [commentsByPost, setCommentsByPost] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState('ทั้งหมด');

  const [authorName, setAuthorName] = useState('');
  const [tag, setTag] = useState('พูดคุย');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // เก็บข้อความฟอร์มคอมเมนต์แยกตาม post.id
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentSubmittingId, setCommentSubmittingId] = useState(null);

  const previewUrl = useMemo(() => {
    if (!imageFile) return null;
    return URL.createObjectURL(imageFile);
  }, [imageFile]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    fetchFeedData();
  }, []);

  async function fetchFeedData() {
    setLoading(true);
    const [postsRes, commentsRes] = await Promise.all([
      supabase.from('community_posts').select('*').order('created_at', { ascending: false }),
      supabase.from('community_comments').select('*').order('created_at', { ascending: true }),
    ]);

    if (!postsRes.error && postsRes.data) {
      setPosts(postsRes.data);
    }

    if (!commentsRes.error && commentsRes.data) {
      const grouped = {};
      commentsRes.data.forEach((c) => {
        if (!grouped[c.post_id]) grouped[c.post_id] = [];
        grouped[c.post_id].push(c);
      });
      setCommentsByPost(grouped);
    }

    setLoading(false);
  }

  async function handleCreatePost(e) {
    e.preventDefault();
    if (!authorName.trim() || !title.trim() || !content.trim()) {
      alert('กรุณากรอกชื่อผู้โพสต์ หัวข้อ และรายละเอียด');
      return;
    }

    setSubmitting(true);
    try {
      const imageUrl = imageFile ? await uploadComplaintImage(imageFile, 'community') : null;

      const { error } = await supabase.from('community_posts').insert([
        {
          author_name: authorName.trim(),
          tag,
          title: title.trim(),
          content: content.trim(),
          image_url: imageUrl,
          likes_count: 0,
        },
      ]);

      if (error) throw error;

      // ส่งแจ้งเตือนจุดสีแดงไปที่กระดิ่งของ "ประชาชน"
      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'community_news',
          title: `ข่าวสารชุมชนใหม่ (${tag})`,
          message: title.trim(),
        },
      ]);

      setAuthorName('');
      setTag('พูดคุย');
      setTitle('');
      setContent('');
      setImageFile(null);
      await fetchFeedData();
    } catch (err) {
      alert(err.message || 'โพสต์ข้อความไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLike(post) {
    const nextLikes = (post.likes_count || 0) + 1;
    setPosts((prev) =>
      prev.map((item) => (item.id === post.id ? { ...item, likes_count: nextLikes } : item))
    );

    const { error } = await supabase
      .from('community_posts')
      .update({ likes_count: nextLikes })
      .eq('id', post.id);

    if (error) {
      await fetchFeedData();
    }
  }

  async function handleDeletePost(id) {
    const ok = window.confirm('ยืนยันการลบโพสต์นี้?');
    if (!ok) return;

    const { error } = await supabase.from('community_posts').delete().eq('id', id);
    if (error) {
      alert(`ลบไม่สำเร็จ: ${error.message}`);
      return;
    }
    await fetchFeedData();
  }

  function updateDraft(postId, field, value) {
    setCommentDrafts((prev) => ({
      ...prev,
      [postId]: {
        name: prev[postId]?.name || '',
        text: prev[postId]?.text || '',
        [field]: value,
      },
    }));
  }

  async function handleAddComment(e, postId) {
    e.preventDefault();
    const draft = commentDrafts[postId] || { name: '', text: '' };
    if (!draft.name.trim() || !draft.text.trim()) {
      alert('กรุณากรอกชื่อและข้อความตอบกลับ');
      return;
    }

    setCommentSubmittingId(postId);
    try {
      const { error } = await supabase.from('community_comments').insert([
        {
          post_id: postId,
          author_name: draft.name.trim(),
          comment_text: draft.text.trim(),
        },
      ]);
      if (error) throw error;

      setCommentDrafts((prev) => ({
        ...prev,
        [postId]: { name: draft.name, text: '' },
      }));
      await fetchFeedData();
    } catch (err) {
      alert(err.message || 'ส่งคอมเมนต์ไม่สำเร็จ');
    } finally {
      setCommentSubmittingId(null);
    }
  }

  async function handleDeleteComment(commentId) {
    const { error } = await supabase.from('community_comments').delete().eq('id', commentId);
    if (!error) {
      await fetchFeedData();
    }
  }

  const filteredPosts = useMemo(() => {
    if (selectedTag === 'ทั้งหมด') return posts;
    return posts.filter((p) => p.tag === selectedTag);
  }, [posts, selectedTag]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-stone-900" />
          <h2 className="text-lg font-bold text-stone-900">ข่าวสารและพูดคุยชุมชน</h2>
        </div>

        <form onSubmit={handleCreatePost} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">ชื่อผู้โพสต์ *</label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="เช่น พี่สมชาย ซอย 5"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">หมวดหมู่โพสต์</label>
              <select
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="พูดคุย">พูดคุย</option>
                <option value="ข่าวสาร">ข่าวสาร</option>
                <option value="แจ้งเตือน">แจ้งเตือน</option>
                <option value="ของหาย">ของหาย</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">หัวข้อเรื่อง *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น แจ้งวันตัดน้ำประปา / ตามหาน้องแมวหาย"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">รายละเอียด *</label>
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="เขียนข่าวสารหรือเรื่องที่ต้องการพูดคุยกับคนในชุมชน..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100">
              <ImagePlus className="h-4 w-4" />
              <span>{imageFile ? 'เปลี่ยนรูปภาพ' : 'แนบรูปภาพ (ถ้ามี)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'กำลังโพสต์...' : 'โพสต์ข้อความ'}
            </button>
          </div>

          {previewUrl && (
            <div className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <img
                src={previewUrl}
                alt="ตัวอย่างรูป"
                className="h-24 w-32 rounded-lg border border-stone-200 object-cover"
              />
              <button
                type="button"
                onClick={() => setImageFile(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ลบรูป
              </button>
            </div>
          )}
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {TAGS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setSelectedTag(t)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              selectedTag === t
                ? 'bg-stone-900 text-white'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            กำลังโหลดโพสต์...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            ยังไม่มีโพสต์ในหมวดหมู่นี้
          </div>
        ) : (
          filteredPosts.map((post) => {
            const postComments = commentsByPost[post.id] || [];
            const draft = commentDrafts[post.id] || { name: '', text: '' };

            return (
              <article
                key={post.id}
                className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-800">
                        {post.tag}
                      </span>
                      <span className="text-xs font-medium text-stone-700">{post.author_name}</span>
                      <span className="text-xs text-stone-400">
                        - {post.created_at ? new Date(post.created_at).toLocaleString('th-TH') : ''}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-stone-900">{post.title}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeletePost(post.id)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-900"
                    title="ลบโพสต์"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <p className="whitespace-pre-line text-sm text-stone-700">{post.content}</p>

                {post.image_url && (
                  <img
                    src={post.image_url}
                    alt={post.title}
                    className="max-h-80 w-full rounded-xl border border-stone-200 object-cover"
                  />
                )}

                <div className="flex items-center gap-3 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleLike(post)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-900 hover:text-white"
                  >
                    <Heart className="h-3.5 w-3.5" />
                    ถูกใจ ({post.likes_count || 0})
                  </button>
                  <span className="text-xs text-stone-500">
                    ความคิดเห็น ({postComments.length})
                  </span>
                </div>

                {/* รายการคอมเมนต์และฟอร์มตอบกลับ */}
                <div className="space-y-2.5 rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5">
                  {postComments.length > 0 && (
                    <div className="space-y-2">
                      {postComments.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                              <CornerDownRight className="h-3 w-3 text-stone-400" />
                              <span>{c.author_name}</span>
                              <span className="font-normal text-[11px] text-stone-400">
                                {c.created_at
                                  ? new Date(c.created_at).toLocaleString('th-TH')
                                  : ''}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-line text-stone-700">{c.comment_text}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-stone-400 hover:text-stone-800"
                            title="ลบคอมเมนต์"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => handleAddComment(e, post.id)}
                    className="grid gap-2 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => updateDraft(post.id, 'name', e.target.value)}
                      placeholder="ชื่อของคุณ"
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                    />
                    <input
                      type="text"
                      value={draft.text}
                      onChange={(e) => updateDraft(post.id, 'text', e.target.value)}
                      placeholder="เขียนความคิดเห็นหรืออัปเดต..."
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-7"
                    />
                    <button
                      type="submit"
                      disabled={commentSubmittingId === post.id}
                      className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 sm:col-span-2"
                    >
                      {commentSubmittingId === post.id ? '...' : 'ตอบกลับ'}
                    </button>
                  </form>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}