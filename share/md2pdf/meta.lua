-- md2pdf: pandoc custom writer that reports what bin/md2pdf needs to know about the documents.
-- Output: one key=value per line.
--   <key>=…       the document's `md2pdf:` front-matter settings
--   __title=…     __author=… (comma-separated)  __date=…  __lang=…  __toc_title=…
--   __h1=N        number of level-1 headings; __h1first=true if the document starts with one
--   __h1text=…    text of the first level-1 heading
--   __mermaid=N   __math=N
local str = pandoc.utils.stringify

local function oneline(s) return (s:gsub("[\r\n]+", " ")) end

local function value(v)
  if type(v) == "boolean" then return v and "true" or "false" end
  if pandoc.utils.type(v) == "List" then                          -- a YAML list, e.g. several authors
    local t = {}
    for _, x in ipairs(v) do t[#t + 1] = str(x) end
    return table.concat(t, ", ")
  end
  return str(v)
end

function Writer(doc, opts)
  local out = {}
  local function put(k, v) out[#out + 1] = k .. "=" .. oneline(v) end
  local m = doc.meta

  if type(m.md2pdf) == "table" then
    for k, v in pairs(m.md2pdf) do put(tostring(k):lower():gsub("-", "_"), value(v)) end
  end
  if m.title then put("__title", str(m.title)) end
  if m.author then put("__author", value(m.author)) end
  if m.date then put("__date", str(m.date)) end
  if m.lang then put("__lang", str(m.lang)) end
  if m["toc-title"] then put("__toc_title", str(m["toc-title"])) end

  local h1, first, mermaid, math = 0, nil, 0, 0
  for i, b in ipairs(doc.blocks) do
    if b.t == "Header" and b.level == 1 then
      h1 = h1 + 1
      if not first then first = str(b) end
      if i == 1 then put("__h1first", "true") end
    end
  end
  doc:walk({
    CodeBlock = function(b)
      if b.classes:includes("mermaid") then mermaid = mermaid + 1 end
      if b.classes:includes("math") then math = math + 1 end
    end,
    Math = function() math = math + 1 end,
  })
  put("__h1", tostring(h1))
  if first then put("__h1text", first) end
  put("__mermaid", tostring(mermaid))
  put("__math", tostring(math))
  return table.concat(out, "\n") .. "\n"
end
