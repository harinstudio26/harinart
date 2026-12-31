begin;
-- PostgREST RETURNING must check NEW row columns directly, not re-query
-- the same table through a STABLE function before the INSERT is visible.
-- Keep the original helper's complete board, owner, publication and access gates.
alter policy harin_posts_read on public.harin_posts using (
 public.harin_is_admin() or (
  public.harin_can_read_board(board_id)
  and exists (
   select 1 from public.harin_boards b where b.id=harin_posts.board_id
   and (b.read_access<>'owner' or harin_posts.author_id=auth.uid())
   and (b.kind not in ('application','inquiry') or harin_posts.author_id=auth.uid())
  )
  and (author_id=auth.uid() or (published and case access
   when 'public' then true
   when 'member' then auth.uid() is not null
   when 'student' then public.harin_is_student()
   when 'purchaser' then public.harin_can_read_post(id) else false end
  ))
 )
);
commit;
