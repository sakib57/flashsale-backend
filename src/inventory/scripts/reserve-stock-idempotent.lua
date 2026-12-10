local existing = redis.call('GET', KEYS[3])
if existing then
  return 2
end

local stock = tonumber(redis.call('GET', KEYS[1]))
if stock == nil then
  return -1
end

local qty = tonumber(ARGV[1])
if stock < qty then
  return 0
end

redis.call('DECRBY', KEYS[1], qty)
redis.call('SET', KEYS[2], ARGV[2], 'EX', tonumber(ARGV[3]))

redis.call('SET', KEYS[3], ARGV[2], 'EX', 3600)

return 1