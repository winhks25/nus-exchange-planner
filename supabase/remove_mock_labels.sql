-- Presentation-only cleanup of the original demo seed. Records remain fictional.
-- Keep IDs, module codes, and relationships intact. A name conflict rolls back.
begin;
select pg_advisory_xact_lock(20261217, 1050100);

do $$
declare
  col record;
  expression text;
begin
  for col in
    select table_name, column_name from information_schema.columns
    where table_schema = 'public' and data_type = 'text'
      and table_name in (
        'faculties', 'degrees', 'nus_modules', 'pu_modules',
        'partner_universities', 'module_mappings'
      )
      and column_name in (
        'name', 'faculty', 'full_title', 'offering_faculty',
        'source_nus_title', 'source_partner_title', 'source_faculty'
      )
  loop
    expression := format(
      'replace(replace(%I, ''[Mock] '', ''''), '' — synthetic degree programme'', '''')',
      col.column_name
    );
    if col.table_name = 'degrees' and col.column_name in ('name', 'full_title') then
      expression := expression || ' || '' (Honours)''';
    elsif (col.table_name in ('nus_modules', 'pu_modules') and col.column_name = 'name')
       or col.column_name in ('source_nus_title', 'source_partner_title') then
      expression := 'replace(' || expression || ', '' / '', '' (Honours) / '')';
    end if;
    execute format('update public.%I set %I = %s where %I like ''[Mock] %%''',
                   col.table_name, col.column_name, expression, col.column_name);
  end loop;
end $$;
commit;
