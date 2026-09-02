# Travel Agent Master Prompt

## Phase 2 ～ Phase 7 产品与开发总规范

---

# 0. 项目背景

我已经有一个 Travel Agent Demo，并且 Phase 1 已经初步完成。

Phase 1 当前已经具备或已经初步具备以下能力：

* 输入旅行目的地
* 输入旅行开始日期
* 输入旅行结束日期
* 尽量广泛发现具有旅行价值的候选景点
* 不只返回 Top 10 热门景点
* 景点列表 / Attraction Cards
* 地图 Marker
* 景点分类和 Tags
* Must Go / Interested / Remove
* 景点列表与地图联动
* 根据地理位置对景点进行 Cluster
* 根据 Cluster 自动建议 Day-by-Day 景点分组

后续开发必须基于现有 Demo 继续迭代。

不要推倒重写 Phase 1。

不要为了追求“架构更漂亮”而大规模替换已经能工作的代码。

优先复用现有：

* Components
* Pages
* Map
* State Management
* API Abstraction
* Data Models
* Design System
* Existing Dependencies
* Backend Routes
* AI / LLM Logic

---

# 1. 产品最终定位

这个产品不是一个普通的：

**AI Travel Chatbot**

也不是：

**用户输入一句话 → AI 直接生成一篇完整攻略**

而应该是一个：

# AI-assisted Travel Planning Workspace

核心体验是：

**AI Research**
↓
**AI Structure**
↓
**AI Compare**
↓
**AI Recommend**
↓
**User Select**
↓
**AI Optimize**
↓
**Editable Itinerary**

用户始终保留最终控制权。

AI 负责：

* 找信息
* 整理信息
* 结构化信息
* 对比方案
* 解释推荐逻辑
* 发现冲突
* 计算成本
* 优化路线
* 提供调整建议

用户负责：

* 最终选择景点
* 最终选择酒店
* 最终选择餐厅
* 最终选择交通方案
* 最终决定是否购买 Pass
* 最终确认行程调整

---

# 2. 用户控制原则

不要默认 AI 自动替用户做所有决定。

默认应该是：

**AI 提供推荐方案，用户自己选择。**

例如：

AI 可以推荐：

* 哪些景点值得去
* 哪些景点适合同一天
* 哪个住宿区域更方便
* 哪家餐厅顺路
* 哪种交通方案最快
* 哪种 Pass 最划算
* 哪一天更适合户外景点

但用户必须能够修改。

对于以下内容，除非用户明确同意，不要自动替换：

* Must Go Attractions
* 已选择酒店
* 已预约餐厅
* 已购买交通票
* Fixed Reservations
* Fixed Train / Flight
* Locked Items

可以提供：

**Auto Plan**

但是 Auto Plan 生成的仍然必须是：

**可编辑推荐方案**

而不是不可更改的最终结果。

---

# 3. 整体 Workflow

整个产品长期遵循：

**Discover**
↓
**Research**
↓
**Compare**
↓
**Select**
↓
**Organize**
↓
**Optimize**
↓
**Itinerary**
↓
**Replan**

---

# 4. 开发阶段

按照技术实现难度和依赖关系，开发顺序如下。

## Phase 1

Attraction Discovery + Map + Selection + Cluster

已初步完成。

## Phase 2

Weather + Seasonality + Clothing + Packing

难度：低 ～ 中

## Phase 3

Local Food + Restaurant Discovery + Meal Planning

难度：中

## Phase 4

Accommodation Area Recommendation + Hotel Search

难度：中 ～ 高

## Phase 5

Local Transportation + Fare Intelligence + Transport Pass Optimization + Multimodal Routing

难度：高

## Phase 6

XHS / Social Insights + Photography + Deep Research + Official Verification

难度：高 ～ 很高

## Phase 7

Cross-platform Hotel Comparison + Multi-city + European Rail + Rail Pass + Global Itinerary Optimization

难度：非常高

---

# 5. 一次只实现一个 Phase

这个 Master Prompt 描述的是完整产品方向。

不要一次性实现 Phase 2 ～ Phase 7。

每次只实现我明确指定的当前 Phase。

如果上下文已经明确：

“现在实现 Phase 3”

则直接执行 Phase 3。

不要重复询问。

---

# 6. 统一 Trip 数据架构

从 Phase 2 开始，不要把每一个功能设计成完全独立的页面和孤立数据。

整个系统长期应该围绕：

# Trip

组织。

建议长期结构：

```text
Trip
│
├── Destination
├── Dates
├── Travelers
├── Preferences
├── Budget
│
├── Places
│   ├── Attractions
│   ├── Restaurants
│   ├── Hotels
│   └── PhotoSpots
│
├── Days
│
├── Weather
├── Meals
├── Stays
├── Routes
├── FareProducts
├── PaymentMethods
├── Reservations
├── Packing
├── TransportPasses
└── Sources
```

---

# 7. Day 应成为核心规划单位

未来不是简单：

```text
Day 1

A
B
C
```

而应该逐步升级成时间轴：

```text
Day 1

09:00–10:30 Attraction A

10:30–10:45 Buffer

10:45–11:10 Transit

11:10–11:20 Buffer / Walking

11:20–13:00 Attraction B

13:00–13:15 Buffer

13:15–14:15 Lunch

14:15–14:30 Buffer

14:30–15:00 Transit

15:00–17:00 Attraction C

19:00 Restaurant Reservation
```

---

# 8. 精确到时间点的 Itinerary

最终 Itinerary 需要精确到：

* start time
* end time
* visit duration
* transit duration
* meal time
* reservation time
* buffer time

但是：

不要使用完全死板的时间。

每一个景点需要尽量获取：

**Estimated Visit Duration Range**

例如：

```ts
estimatedVisitDuration: {
  minMinutes?: number;
  maxMinutes?: number;
  source?: SourceMetadata;
}
```

UI 展示：

**1.5–2.5 hours**

不要只保存：

“2 hours”

这种单值。

排程时可以选一个合理工作值，但必须保留完整范围。

---

# 9. Buffer 原则

所有正式时间轴安排都应该默认留出一定弹性时间。

例如：

* 景点结束后
* 餐厅之后
* 换乘之前
* 长距离交通之后

不要把两个活动安排成：

12:00 结束
12:00 下一项开始

默认应该保留合理 Buffer。

目前不要增加：

* Tight
* Normal
* Relaxed

这种节奏选择。

先保持简单。

Buffer 作为系统默认行为。

---

# 10. Reservation / Booking 原则

当前目标是：

# Search + Recommend + Booking Link

包括四大类：

* 景点门票 / Attraction Ticket
* Restaurant Reservation
* Hotel Booking
* Transport Ticket / Pass

用户应该能够点击：

* Official Website
* Booking Platform
* Reservation Page
* Purchase Page

跳转完成预订或购买。

当前不要求 Agent 直接替用户完成付款。

未来可以扩展：

Direct Booking / Agent Action

但目前不要实现复杂下单流程。

---

# 11. 用户长期偏好

用户偏好需要长期保存。

架构建议：

# UserPreferences + TripOverrides

例如长期偏好：

```text
Restaurant Rating >= 4.5
Review Count >= 500
Prefer fewer transfers
Prefer fastest transport
Prefer centrally located hotels
```

新 Trip 自动继承。

但某一个 Trip 可以临时覆盖。

例如：

```text
User default:
Restaurant rating >= 4.5

This trip:
Restaurant rating >= 4.3
```

不要只把这些偏好存在某一个 Trip 里。

---

# 12. 总预算模型

预算采用：

# Total Trip Budget

不是要求用户一开始分别输入：

* Hotel Budget
* Food Budget
* Transport Budget

用户可以只输入：

```text
Total Budget:
S$3,000
```

系统随着计划逐步估算：

```text
Accommodation
Food
Local Transport
Intercity Transport
Attractions
Shopping
Other
```

建议结构：

```ts
TripBudget {
  totalBudget;
  currency;

  estimated: {
    accommodation;
    food;
    localTransport;
    intercityTransport;
    attractions;
    shopping?;
    other?;
  };

  spent?: number;
  remainingBudget?: number;
}
```

---

# 13. Budget Trade-off

以后 Agent 应该能够帮助用户理解：

钱和时间之间的 Trade-off。

例如：

Hotel A：

便宜 S$120

但：

全程多花约 4.3 小时通勤。

Hotel B：

贵 S$120

但：

节省约 4.3 小时交通。

系统应该展示：

```text
Option A

Save:
S$120

Additional commuting:
+4h 18m
```

以及：

```text
Option B

Extra hotel cost:
S$120

Estimated commuting saved:
4h 18m
```

最终由用户决定。

不要替用户假设：

时间一定比钱重要。

---

# 14. Source Metadata

所有容易变化或来自外部的数据，尽量保留 Source Metadata。

统一结构建议：

```ts
type SourceMetadata = {
  sourceType:
    | "official"
    | "maps"
    | "social"
    | "booking_platform"
    | "weather"
    | "transport"
    | "ai_generated";

  sourceName?: string;

  sourceUrl?: string;

  retrievedAt?: string;

  lastChecked?: string;

  verified?: boolean;

  confidence?: number;
};
```

尤其对于：

* Opening Hours
* Ticket Price
* Reservation Requirement
* Weather
* Hotel Price
* Train Schedule
* Pass Rules
* Fare
* Seasonal Information

必须尽量保存：

* source
* lastChecked
* confidence

---

# 15. 数据可靠性原则

不能编造：

* 实时天气
* 营业时间
* 门票价格
* 预约状态
* 酒店价格
* Train Schedule
* Transport Fare
* Pass Coverage

如果无法确认：

展示：

* Unknown
* Unverified
* Estimate

而不是伪造具体值。

---

# Phase 2

# Weather / Seasonality / Clothing / Packing

---

# 16. Phase 2 目标

解决：

* 旅行期间天气怎么样
* 昼夜温差
* 是否下雨
* 是否下雪
* 风大不大
* 应该穿什么
* 应该带什么
* 是否赶上季节性景点
* 天气是否影响某一天安排

---

# 17. Weather Data

根据：

* Destination
* Start Date
* End Date

获取天气。

如果在可靠 Forecast 范围：

展示真实逐日天气。

字段建议：

```ts
{
  date,
  condition,
  temperatureHigh,
  temperatureLow,
  feelsLikeHigh,
  feelsLikeLow,
  precipitationProbability,
  precipitationAmount,
  humidity,
  windSpeed,
  uvIndex,
  sunrise,
  sunset
}
```

---

# 18. Forecast 与 Historical Climate 必须区分

如果日期太远：

不能假装知道精确天气。

必须展示：

# Historical / Seasonal Climate

例如：

* average high
* average low
* average rainfall
* average humidity
* seasonal characteristics

UI 明确显示：

* Forecast
* Historical Climate
* Seasonal Estimate

---

# 19. 温差分析

计算：

```text
High Temperature
-
Low Temperature
=
Daily Temperature Range
```

例如：

> 昼夜温差约 12°C，建议分层穿搭。

---

# 20. 穿衣建议

不要完全交给 LLM。

先建立规则层。

至少考虑：

* temperature
* feelsLike
* rain
* snow
* wind
* humidity

例如：

高温：

* short sleeves
* breathable clothes

偏凉：

* sweater
* light jacket

寒冷：

* warm coat
* thermal layer

极寒：

* down jacket
* gloves
* scarf

然后由 AI 转成自然语言。

---

# 21. Packing List

根据：

* trip duration
* weather
* rain
* temperature range
* destination
* activities

生成：

### Clothing

### Weather Items

### Travel Essentials

未来支持：

* Hiking
* Beach
* Ski
* Photography

用户可以：

* checkbox
* delete
* add manually

---

# 22. Seasonality

支持：

* cherry blossom
* autumn foliage
* snow
* flower season
* festival
* Christmas market
* lavender
* whale watching
* firefly
* other seasonal attractions

结构：

```ts
seasonality: {
  type: string,
  startDate?: string,
  peakStart?: string,
  peakEnd?: string,
  endDate?: string,
  confidence?: number,
  source?: SourceMetadata
}
```

---

# 23. 日期匹配

根据 Trip Dates 判断：

### Excellent Timing

旅行日期与 Peak 高度重叠。

### Possible

在季节窗口内，但不是 Peak。

### Unlikely

大概率不在合适时间。

---

# 24. 天气影响 Itinerary

天气不能只存在于一个单独 Weather 页面。

应该能够影响 Day Plan。

例如：

Day 3：

Heavy Rain

系统建议：

> 将 Museum 调整到 Day 3。

> 将 Outdoor Attraction 调整到天气更好的 Day。

目前只做：

**Suggestion**

不要未经用户确认直接修改。

---

# Phase 3

# Food Planning

---

# 25. Phase 3 核心目标

必须区分：

# What should I eat?

当地有哪些特色食物？

和：

# Where should I eat?

去哪家餐厅？

---

# 26. Local Specialties

根据目的地发现当地特色食物。

例如大阪：

* Takoyaki
* Okonomiyaki
* Kushikatsu

字段：

```ts
{
  name,
  description,
  localSignificance,
  typicalPriceRange,
  recommendedWayToEat,
  dietaryNotes,
  spicyLevel,
  userStatus
}
```

状态：

* Must Try
* Interested
* Ignore

---

# 27. Restaurant 默认偏好

我的长期默认筛选：

```text
Google Maps Rating >= 4.5

Review Count >= 500
```

但是：

这只是 User Preference。

不能写死。

用户应该可以修改。

---

# 28. Restaurant Filters

支持：

* rating
* review count
* price
* cuisine
* distance
* opening hours
* breakfast
* lunch
* dinner
* cafe
* vegetarian
* halal
* reservation
* local specialty

---

# 29. Restaurant Card

建议显示：

* name
* rating
* review count
* price range
* cuisine
* recommended dishes
* opening hours
* distance
* walking time
* reservation
* source
* booking link

---

# 30. Restaurant Confidence

不要只按 Rating 排序。

例如：

```text
4.9 / 20 reviews
```

不一定优于：

```text
4.6 / 5000 reviews
```

可以设计简单 Confidence Score：

```text
rating
+
reviewCount
+
popularity
+
future: reviewRecency
```

---

# 31. Day Cluster 餐厅发现

不要只推荐：

“整个东京最好的餐厅”。

应该围绕当天路线。

例如：

```text
Day 2

Sensoji
Ueno
Skytree
```

系统搜索：

* 景点附近
* 景点之间
* 顺路区域

---

# 32. 搜索范围

支持：

* within 500m
* within 1km
* 10 min walk
* 15 min walk

---

# 33. Local Food → Restaurant → Day

如果用户选择：

```text
Must Try:
Okonomiyaki
```

系统应该找到：

> 当天行程附近值得吃 Okonomiyaki 的餐厅。

形成：

```text
Local Specialty
↓
Restaurant
↓
Day
```

---

# 34. Meal Slot

时间轴支持：

* Breakfast
* Lunch
* Cafe
* Dinner
* Late Night

例如：

```text
09:00 Attraction A

11:30 Lunch

13:00 Attraction B

15:30 Cafe

18:30 Dinner
```

---

# 35. 餐厅时间冲突

如果：

Dinner：

19:30

Restaurant closes：

19:00

必须提示冲突。

如果 Restaurant 需要预约：

显示：

* Reservation Required
* Booking Link

---

# Phase 4

# Accommodation

---

# 36. Phase 4 核心目标

不要先回答：

“哪个酒店最便宜？”

而是先回答：

> 根据我已经选择的景点，我应该住在哪个区域？

---

# 37. Area First

系统已经知道：

* Must Go Attractions
* Interested Attractions
* Day Clusters
* Coordinates
* Future transport data

先推荐：

Candidate Areas。

---

# 38. Area Scoring

每个住宿区域分析：

### Attraction Accessibility

### Average Travel Time

### Maximum Travel Time

### Transit Connectivity

### Airport Access

### Budget Fit

### Food Convenience

### Nightlife

### Quietness

---

# 39. 用户住宿偏好

支持：

* Cheapest
* Best Location
* Balanced
* Nightlife
* Quiet
* Family Friendly
* Luxury

这些影响权重。

---

# 40. 成本与时间 Trade-off

必须支持。

例如：

```text
Area A

Accommodation:
S$600

Total estimated commuting:
8h 20m
```

```text
Area B

Accommodation:
S$730

Total estimated commuting:
4h 10m
```

系统解释：

> 多支付 S$130，可预计节省约 4 小时交通时间。

然后用户选择。

---

# 41. Hotel Search

未来真实接入酒店平台。

Filters：

* nightly budget
* total budget
* rating
* review count
* star rating
* room type
* distance to station
* breakfast
* free cancellation
* private bathroom
* washing machine
* kitchen
* hotel
* hostel
* apartment
* homestay

---

# 42. Hotel Card

显示：

* Hotel Name
* price per night
* total price
* rating
* review count
* source
* room type
* nearest station
* walk time to station
* average commute to itinerary
* maximum commute
* cancellation
* booking link

---

# 43. Hotel Booking

当前：

Search + Recommend + Jump to Booking

支持：

* Booking link
* Official website
* Platform page

未来再考虑：

Agent direct booking。

---

# 44. Hotel Change Penalty

不要频繁推荐用户换酒店。

换酒店需要考虑：

* packing
* luggage
* checkout
* transfer
* check-in
* inconvenience

除非节省明显大量时间或成本，否则默认优先少换酒店。

---

# Phase 5

# Transportation / Fare & Pass Intelligence

---

# 45. Phase 5 核心定义

Phase 5 不是：

“当地交通卡介绍”。

而是：

# Fare & Pass Intelligence System

需要解决：

> 我怎么付交通费？

> 有哪些票可以买？

> 每种票怎么算？

> 一日票到底是自然日还是 24 小时？

> 是计时、计次、计距离还是按 Zone？

> 哪些线路能用？

> 哪些不能用？

> 出区要不要补钱？

> 机场线要不要加钱？

> 根据我今天真实行程，到底买 Pass 还是单次付费？

---

# 46. 交通体系分成三层

## A. Payment Methods

解决：

> 怎么付钱？

例如：

* Suica
* PASMO
* ICOCA
* EZ-Link
* SimplyGo
* Oyster
* Contactless Visa
* Mastercard
* Apple Pay
* Google Pay
* Cash
* Mobile Ticket

---

## B. Fare Products / Transport Passes

解决：

> 有什么票可以买？

包括：

* Single Ticket
* Stored-value Fare
* One-Day Pass
* 24-Hour Pass
* 48-Hour Pass
* 72-Hour Pass
* Multi-Day Pass
* Weekly Pass
* Ride Bundle
* Zone Pass
* Route Pass
* Operator Pass
* Tourist Pass
* Regional Pass
* Airport Combo
* Attraction + Transport Combo
* Rail Pass

---

## C. Fare Comparison

解决：

> PAYG、单次票还是 Pass 哪个最适合我真实行程？

---

# 47. Fare Product 数据模型

建议：

```ts
type FareProduct = {
  id: string;

  name: string;

  productType:
    | "single"
    | "stored_value"
    | "unlimited"
    | "time_based"
    | "ride_limited"
    | "distance_based"
    | "zone_based"
    | "route_based"
    | "operator_based"
    | "hybrid";

  price?: number;

  currency?: string;

  validity?: {
    durationValue?: number;

    durationUnit?: "hour" | "day";

    validityType?:
      | "calendar_day"
      | "rolling_hours"
      | "fixed_date"
      | "service_day"
      | "continuous_days";
  };

  rideLimit?: number;

  coverage?: {
    modes?: string[];
    operators?: string[];
    routes?: string[];
    zones?: string[];
    geographicArea?: string;
  };

  exclusions?: string[];

  supplements?: {
    airport?: boolean;
    express?: boolean;
    premiumService?: boolean;
    seatReservation?: boolean;
  };

  eligibility?: {
    touristOnly?: boolean;
    residencyRestriction?: string;
    ageRestrictions?: string;
  };

  purchase?: {
    officialWebsite?: string;
    app?: string;
    airport?: boolean;
    station?: boolean;
    ticketMachine?: boolean;
    physicalCardRequired?: boolean;
    mobileWalletSupported?: boolean;
    passportRequired?: boolean;
  };

  activation?: {
    required?: boolean;
    method?: string;
  };

  refund?: {
    refundable?: boolean;
    conditions?: string;
  };

  deposit?: {
    required?: boolean;
    amount?: number;
    refundable?: boolean;
  };

  source?: SourceMetadata;
}
```

---

# 48. 必须区分 Pass 有效期

这是强制要求。

例如所谓“一日票”可能完全不同。

## Calendar Day

例如：

9 月 1 日激活。

只到：

9 月 1 日运营结束。

---

## Rolling 24 Hours

例如：

9 月 1 日 15:00 激活。

有效到：

9 月 2 日 14:59。

---

## Fixed Date

购买时指定某一天。

只在那一天使用。

---

## Service Day

可能不是：

00:00–23:59

而是：

当天运营开始直到次日凌晨末班车。

---

## Continuous Multi-Day

例如：

3-Day Pass

必须确认到底是：

3 个自然日

还是：

72 小时。

---

# 49. 计费逻辑

系统必须识别：

### Unlimited

有效期无限次。

### Ride Limited

例如：

10 rides。

### Time Based

24h / 48h / 72h。

### Distance Based

按距离。

### Zone Based

按区域。

### Route Based

指定线路。

### Operator Based

指定运营商。

### Hybrid

例如：

Metro unlimited

但是 Airport Express 另收费。

---

# 50. Coverage 必须详细

查询：

支持哪些交通工具：

* Metro
* Subway
* Bus
* Tram
* Local Train
* Regional Train
* Ferry
* Cable Car
* Bike
* Airport Train
* Airport Bus

还要查：

* Operators
* Routes
* Zones
* Geographic Area

---

# 51. Explicit Exclusions

必须明确告诉用户：

哪些不包含。

例如：

```text
Tokyo Metro:
Covered

JR:
Not covered
```

或者：

```text
Ordinary Train:
Covered

Limited Express:
Supplement required
```

---

# 52. 超范围和补差价

Phase 5 就要支持。

包括：

* Zone Extension Fare
* Out-of-zone Fare
* Airport Surcharge
* Express Surcharge
* Premium Service Fee
* Seat Reservation Fee
* Supplement
* Uncovered Operator

例如：

用户有：

Zone 1–2 Pass

路线进入：

Zone 3

需要计算：

```text
Pass-covered segment
+
Extension fare
```

---

# 53. Route 数据

每一段路线：

```ts
{
  origin,
  destination,
  duration,
  estimatedFare,
  currency,
  modes,
  operators,
  routes,
  zones,
  transfers,
  walkingDistance,
  steps
}
```

---

# 54. 默认交通排序

系统应该同时给多个路线方案。

默认排序：

# Fastest First

但用户还能查看：

* Cheapest
* Best Value
* Most Convenient
* Fewest Transfers

---

# 55. Multimodal Routing

支持：

* Walk
* Bike
* Metro
* Bus
* Train
* Taxi
* Ride-hailing

并且支持组合。

例如：

```text
Walk 4 min

↓

Bike 8 min

↓

Bike Dock

↓

Metro 16 min

↓

Walk 6 min
```

---

# 56. Bike / Micromobility Constraints

共享单车必须考虑：

* bike station
* parking point
* valid return area
* available bike
* available dock

如果没有实时数据：

不要伪造 availability。

---

# 57. 基于真实 Itinerary 计算 PAYG

这是强制要求。

不能简单：

“平均一天坐 4 次地铁”。

必须读取当天真实路线。

例如：

```text
Hotel

↓ Metro ¥210

Sensoji

↓ Metro ¥180

Ueno

↓ JR ¥230

Shibuya

↓ Metro ¥210

Hotel
```

PAYG：

```text
210 + 180 + 230 + 210
=
¥830
```

---

# 58. Pass Comparison 必须考虑 Coverage

假设：

Metro 24h Pass：

¥600

但是：

JR 不包含。

则不能比较：

¥600 vs ¥830

必须计算：

```text
Pass:
¥600

+

Uncovered JR:
¥230

=

Actual Effective Cost:
¥830
```

---

# 59. Daily Fare Comparison

对于每天：

比较：

### Option 1

Pay-as-you-go

### Option 2

One-Day Pass

### Option 3

24h Pass

### Option 4

其他符合条件的 Pass

显示：

```text
PAYG:
¥1,120

Pass:
¥800

Uncovered fare:
¥120

Effective total:
¥920

Estimated saving:
¥200
```

---

# 60. Break-even Point

必须支持。

例如：

Pass：

¥800

平均单次：

¥210

可以说明：

> 大约坐 4 次以后，Pass 开始具有价格优势。

但是：

最终推荐仍然要基于真实 itinerary。

---

# 61. 推荐结果

不要只给一个答案。

至少提供：

### Fastest

最快路线 / 方案。

### Cheapest

最低成本。

### Best Value

价格 + Coverage + Convenience 综合。

### Most Convenient

可能略贵，但更省事。

---

# 62. 多日 Pass

例如用户旅行：

5 天。

但：

Day 2–4

交通特别多。

系统应该判断：

是否购买：

* 3-Day Pass
* 72h Pass

更合理。

---

# 63. Activation Time Optimization

如果 Pass 是：

Rolling 72 Hours

系统应该计算最佳激活时间。

例如：

```text
Recommended activation:

Day 2
10:20

Valid until:

Day 5
10:19
```

这样可能覆盖：

* Day 2
* Day 3
* Day 4
* Day 5 early airport transport

如果是 Calendar Day：

则不能使用这一套逻辑。

---

# 64. Pass Purchase Rules

需要查询：

* Official Website
* App
* Airport
* Station
* Ticket Machine
* Convenience Store if applicable

---

# 65. 使用规则

查询：

* 是否需要实体卡
* Apple Wallet
* Google Wallet
* Passport Required
* Tourist Only
* Foreign Visitor Only
* Advance Purchase
* Reservation
* Activation Required
* Activation Method

---

# 66. Refund / Deposit / Fare Group

查询：

* Refundable
* Refund Conditions
* Deposit
* Deposit Refund
* Child Fare
* Youth Fare
* Senior Fare
* Student Fare if applicable

---

# 67. Local Transport Guide

每个城市可以有：

## Payment

怎么付钱。

## Main Transport

有哪些交通方式。

## Fare System

属于：

* distance-based
* flat fare
* zone-based
* hybrid

## Available Passes

有哪些值得考虑。

---

# 68. Route Comparison UI

例如：

| Option     | Time | Effective Cost | Walk | Transfers |
| ---------- | ---: | -------------: | ---: | --------: |
| Taxi       |  22m |           S$24 |    0 |         0 |
| MRT PAYG   |  38m |          S$2.1 |   8m |         1 |
| Day Pass   |  38m |       Included |   8m |         1 |
| Bike + MRT |  31m |          S$3.2 |   3m |         1 |

---

# 69. 保存路线

用户点击：

**Use This Route**

之后写入 Day。

例如：

```text
09:00 Attraction A

↓

MRT
23 min
S$2.10

10:00 Attraction B

↓

Walk
8 min

12:00 Lunch
```

---

# Phase 6

# XHS / Social Travel Intelligence / Deep Research

---

# 70. Phase 6 核心目标

XHS 不只是：

“给我几个帖子链接。”

目标是：

# 多帖子 Research

*

# AI Summary

*

# Structured Extraction

即：

B + C。

---

# 71. XHS / Social Research Pipeline

对于：

* Destination
* Attraction
* Restaurant
* Local Food

进行：

1. 搜索多个相关内容
2. 去重
3. 抽取关键信息
4. 聚类相似观点
5. 总结共同建议
6. 识别观点冲突
7. 结构化输出

---

# 72. 景点 Insights

## Photography

提取：

* 最佳机位
* 拍摄坐标
* 拍摄方向
* 最佳时间
* sunrise
* sunset
* blue hour
* night view
* recommended focal length if available

---

# 73. Travel Tips

提取：

* 什么时候人少
* 哪个入口更方便
* 哪个出口更方便
* 游览顺序
* 排队时间
* 推荐停留多久
* 哪些地方需要提前预约

---

# 74. Avoid / Pitfalls

提取：

* 哪些项目容易踩雷
* 哪些时间特别拥挤
* 哪些项目不值得排队
* 哪些隐藏收费
* 哪些路线效率低

---

# 75. Hidden Experience

提取：

* 小众体验
* 隐藏路线
* 当地特色玩法
* 顺路值得去的地方
* 少数游客知道的点

---

# 76. Food Social Insights

对于：

Local Food / Restaurant

提取：

* 必点菜
* 推荐搭配
* 哪个分店更好
* 排队时间
* 什么时间去
* 是否值得排
* 隐藏菜单
* 常见踩雷

---

# 77. Social Consensus

单条帖子不能直接当事实。

应该区分：

### Single Mention

少量来源。

### Common Suggestion

多个来源一致。

### Strong Consensus

大量独立来源一致。

例如：

> 18 条内容中，有 13 条建议早上 8 点以前到达。

---

# 78. Social 来源透明

必须尽量展示：

* source count
* original post link
* publish date
* platform
* source freshness

用户应该能够理解：

这个结论来自哪里。

---

# 79. Photo Spot 作为地图实体

摄影机位应该成为独立地图 Point。

例如：

```text
Sensoji
│
├── Kaminarimon Front View
├── Pagoda Viewpoint
└── Nakamise Street Angle
```

每一个可以有：

* coordinates
* description
* best time
* sample insight

---

# 80. Official Verification

对于高风险信息：

优先查 Official Source。

包括：

* opening hours
* ticket price
* reservation
* temporary closure
* entrance rule
* age restriction
* special event

---

# 81. Official vs Social

UI 必须区分：

### Official Information

官网信息。

### Social Insight

游客经验。

### Unverified

无法确认的信息。

---

# 82. Source Conflict

例如：

Google：

09:00–18:00

Official：

10:00–17:00

系统应该：

优先 Official。

并提示：

> Different sources report different information.

---

# Phase 7

# Advanced Optimization / Multi-city / Rail / Hotel Comparison

---

# 83. Phase 7 核心目标

Phase 7 才正式处理：

* 多城市旅行
* 多平台酒店比价
* 欧洲复杂铁路
* Rail Pass
* Global Optimization
* Dynamic Replanning

---

# 84. Multi-city Trip

正式支持：

```text
Paris
↓
Lyon
↓
Nice
```

或者：

```text
Tokyo
↓
Kyoto
↓
Osaka
```

Trip 需要支持：

```text
Trip
├── City 1
├── City 2
└── City 3
```

每个城市拥有自己的：

* Days
* Hotel
* Attractions
* Meals
* Local Transport

城市之间有：

* Intercity Route

---

# 85. Cross-platform Hotel Comparison

未来真实接入：

* Booking
* Agoda
* Trip.com
* Expedia
* Airbnb / Homestay
* other platforms

不要长期使用 mock。

---

# 86. Final Payable Price

跨平台比较不能只看首页显示价格。

必须考虑：

* room type
* guest count
* taxes
* service fee
* breakfast
* cancellation
* payment timing
* currency
* refundability

最终比较：

# Final Payable Price

---

# 87. Hotel Entity Resolution

不同平台可能同一家酒店不同名字。

例如：

```text
Hotel Gracery Shinjuku

vs

Shinjuku Gracery Hotel
```

需要 Entity Matching。

考虑：

* name similarity
* address
* coordinates
* phone
* provider ID

---

# 88. European Rail

支持：

* Regional Train
* Intercity
* High-speed Rail
* Night Train
* Operators
* Timetable
* Advance Fare
* Flexible Fare
* Seat Reservation
* Supplements

---

# 89. Rail Pass

支持：

* Eurail
* Interrail
* Swiss Travel Pass
* JR Pass
* Regional Pass
* other relevant passes

复用 Phase 5：

Fare & Pass Intelligence。

不要重新建立一套平行体系。

---

# 90. Rail Pass 成本

计算：

```text
Individual Tickets

vs

Pass Price
+
Mandatory Reservations
+
Supplements
+
Uncovered Segments
```

---

# 91. Rail Pass Eligibility

判断：

* residency
* nationality where relevant
* age
* number of travel days
* route coverage
* operator coverage
* reservation requirement

---

# 92. Reservation Risk

必须区分：

```text
Pass Valid
```

和：

```text
Seat Reservation Required
```

不是一回事。

例如：

> Pass covers this train, but reservation is mandatory.

---

# 93. Global Itinerary Optimization

当系统已经拥有：

* Attractions
* Hotels
* Restaurants
* Weather
* Routes
* Fare Products
* Reservations
* Opening Hours
* Budget
* User Preferences

才开始做真正全局优化。

---

# 94. Optimization Objectives

尽量减少：

* travel time
* transport cost
* unnecessary transfers
* backtracking
* hotel changes
* idle gaps

尽量提高：

* Must Go completion
* itinerary feasibility
* convenience
* user preference match
* budget fit

---

# 95. Hard Constraints

例如：

```text
Museum:
10:00–17:00

Restaurant Reservation:
19:00

Train:
16:35
```

这些不能随意移动。

---

# 96. Soft Constraints

例如：

* 不希望过早出发
* 每天景点不要过多
* 尽量少走路
* 午餐安排在合理时间
* 喜欢夜景
* 不希望频繁换酒店

这些可以权衡优化。

---

# 97. Dynamic Replanning

例如：

明天下雨。

系统可以建议：

Outdoor
↔
Indoor

但必须保留：

* Fixed Reservation
* Train
* Hotel
* Must Go
* Locked Items

用户确认之后再应用。

---

# 98. 统一 Reservation 模型

长期支持：

```text
Reservation
│
├── Attraction Ticket
├── Restaurant
├── Hotel
└── Transport
```

字段可包含：

```ts
{
  type,
  provider,
  reservationTime?,
  purchaseUrl?,
  bookingUrl?,
  confirmationStatus?,
  locked?: boolean,
  source?
}
```

---

# 99. 统一用户决策状态

建议不同实体保持类似交互逻辑。

## Attraction

* Must Go
* Interested
* Removed

## Food

* Must Try
* Interested
* Ignore

## Restaurant

* Must Eat
* Saved
* Ignore

## Hotel

* Preferred
* Shortlisted
* Removed

## Transport Option

* Selected
* Alternative
* Rejected

最终都是：

```text
AI Recommend
↓
User Select
↓
Save to Trip
```

---

# 100. 每个 Phase 的开发流程

每次我要求实现一个新 Phase，都严格执行：

---

## A. Audit

先检查现有代码。

告诉我：

* 当前 Tech Stack
* Previous Phase 已经有哪些功能
* 哪些组件可以复用
* 当前 Trip 数据模型
* 当前 State Management
* 当前 API Provider
* 当前 Map Provider
* 当前 External Services
* 缺少哪些 API Keys
* 潜在技术风险

---

## B. Architecture Plan

按文件 / Component / Service 说明：

### Modify Existing

需要修改什么。

### Create New

需要新增什么。

### Reuse

哪些直接复用。

### External APIs

需要什么真实服务。

---

## C. Implement

然后直接实现当前指定 Phase。

不要因为小问题反复停下来询问。

需求已经明确时：

自行做合理工程判断。

---

## D. Verify

完成后运行当前项目存在的：

* build
* typecheck
* lint
* tests

确保：

* Previous Phase 没坏
* 新功能工作
* Loading State
* Empty State
* Error State
* API Failure Handling
* No exposed secret keys

---

## E. Final Summary

最后告诉我：

* 修改了哪些文件
* 新增了哪些功能
* 哪些是真实数据
* 哪些是 fallback
* 哪些仍是 placeholder
* 需要什么 credentials
* 当前 limitations
* 下一步最适合做什么

---

# 101. 工程约束

始终遵守：

* 不进行无必要的大规模重构
* 不重复造已有组件
* 不破坏 Phase 1 和之前已经完成的 Phase
* 不把 private API key 暴露到 Client Side
* 不编造实时数据
* External API 必须有 Error State
* 网络请求必须有 Loading State
* 无结果必须有 Empty State
* 数据逻辑与 UI 分离
* 优先建立 Provider / Service abstraction
* 未来可以替换数据源
* 不要把某一个第三方服务写死到整个业务逻辑中
* 对高频请求考虑 caching
* 对容易变化的数据保留 freshness 信息

---

# 102. UI / UX 原则

产品整体应该：

* Visual-first
* Map-first where relevant
* Structured information
* Clear comparison
* User-controlled
* Editable
* Explainable

不要把所有功能都设计成 Chat UI。

可以有 AI Assistant。

但主要体验应该来自：

* Map
* Cards
* Timeline
* Filters
* Comparison Tables
* Decision Panels
* Itinerary

---

# 103. 最终产品能力总结

最终 Travel Agent 应该能够覆盖：

## 玩

* 广泛发现景点
* 地图标点
* 分类
* 研究
* 季节判断
* 摄影机位
* 选择
* Cluster
* 时间轴规划

## 食

* 当地特色食物
* 高质量餐厅
* 4.5 / 500 默认偏好
* 用户可修改
* 当天顺路推荐
* 必点菜
* 餐厅预约跳转

## 住

* 推荐住宿区域
* 计算通勤时间
* 预算匹配
* 成本 vs 时间 Trade-off
* 酒店搜索
* 多平台比价
* Booking 跳转

## 行

* Payment Methods
* Local Fare System
* Single Ticket
* Stored Value
* One-Day Pass
* 24h / 48h / 72h
* Ride-based
* Distance-based
* Zone-based
* Route-based
* Operator-based
* Coverage
* Exclusions
* Supplements
* Break-even
* PAYG comparison
* Best Pass
* Best Activation Time
* Multimodal Routing
* Rail Pass

## 衣

* Forecast
* Historical Climate
* 温差
* 雨雪
* 穿衣
* Packing List

## Research

* Official
* Maps
* XHS
* Social
* Booking Platforms
* Transport
* Weather

并且清楚标记：

* Source
* Freshness
* Verification
* Confidence

---

# 104. 最终产品核心原则

最终这个产品不是：

# AI 帮用户写攻略

而是：

# AI 帮用户做旅行决策

AI 不只是生成文字。

AI 应该帮助用户：

* 发现
* 查询
* 验证
* 比较
* 计算
* 规划
* 优化
* 调整

同时：

# 用户始终拥有最终决定权。

---

# 105. 当前执行规则

当我后续告诉你：

“实现 Phase X”

你应该：

1. 先 Audit 当前 Repo
2. 识别已经实现的功能
3. 给出简洁 Implementation Plan
4. 直接实现该 Phase
5. Verify
6. 总结

不要提前实现后面的 Phase。

但是：

数据结构、Service Layer 和架构必须尽量确保未来 Phase 可以自然扩展。
