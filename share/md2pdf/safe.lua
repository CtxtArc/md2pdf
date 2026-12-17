-- md2pdf --safe: pandoc filter for documents you don't trust (downloaded, from the web).
-- Drops all raw HTML (scripts, event handlers, iframes, forms…), keeps md2pdf's layout markers.
local allowed = { pagebreak = true, keep = true, landscape = true }

local function marker(text)
  local w = text:match("^%s*<!%-%-%s*/?%s*(%a+)%s*%-%->%s*$")
  return w and allowed[w:lower()]
end

return {
  {
    RawBlock = function(el)
      if el.format:match("html") and not marker(el.text) then return {} end
    end,
    RawInline = function(el)
      if el.format:match("html") then return {} end
    end,
  },
}
